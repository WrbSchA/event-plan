// 账号服务：注册、登录、资料与密码
import bcrypt from "bcryptjs";  // 密码哈希库
import { prisma } from '../lib/prisma';  // 数据库客户端
import { signToken } from '../lib/jwt'
import { AppError } from "../errors";   // 带状态码的业务错误
// 对外返回的用户字段
type PublicUser = {
  id: number
  email: string
  nickname: string
  createdAt: Date
}
// 转成对外用户字段
function toPublicUser(u: PublicUser): PublicUser {
  return { id: u.id, email: u.email, nickname: u.nickname, createdAt: u.createdAt }
}
// 注册
export async function register(input: {
  email: string,
  password: string,
  nickname: string
}) {
  const exists = await prisma.user.findUnique({ where: { email: input.email } })
  if (exists) {
    throw new AppError(409, '这个邮箱已经注册过了', 'EMAIL_TAKEN')
  }
  // 密码转哈希
  const passwordHash = await bcrypt.hash(input.password, 10)
  // 写入数据库
  const user = await prisma.user.create({
    data: { email: input.email, passwordHash, nickname: input.nickname }
  })
  return { token: signToken(user.id), user: toPublicUser(user) }
}
// 登录
export async function login(input: {
  email: string, password: string
}) {
  const user = await prisma.user.findUnique({ where: { email: input.email } })
  // 用户不存在与密码错误同提示
  if (!user) {
    throw new AppError(401, '邮箱或密码不正确', 'INVALID_CREDENTIALS')
  }
  const ok = await bcrypt.compare(input.password, user.passwordHash).catch(() => false)
  if (!ok) {
    throw new AppError(401, '邮箱或密码不正确', 'INVALID_CREDENTIALS')
  }
  return { token: signToken(user.id), user: toPublicUser(user) }
}
// 刷新后取当前用户
export async function findMe(userId: number) {
  const user = await prisma.user.findUnique({ where: { id: userId } })
  if (!user) {
    throw new AppError(401, '账户不存在', 'UNAUTHENTTCATED')
  }
  return toPublicUser(user)
}

// 修改昵称
export async function updateProfile(
  userId: number,
  input: { nickname: string }
) {
  // 先查一次，不存在就返回 401
  const exists = await prisma.user.findUnique({ where: { id: userId } })
  if (!exists) {
    throw new AppError(401, "账户不存在，请重新登录", 'UNAUTHENTICATED')
  }

  const user = await prisma.user.update({
    where: { id: userId },
    // 只写昵称这一列
    data: { nickname: input.nickname }
  })
  // 过滤掉密码哈希
  return toPublicUser(user)
}

// 修改密码
export async function changePassword(
  userId: number,
  input: { currentPassword: string; newPassword: string }
) {
  const user = await prisma.user.findUnique({ where: { id: userId } })
  if (!user) {
    throw new AppError(401, '账户不存在，请重新登录', 'UNAUTHENTICATED')
  }
  // 校验当前密码，哈希损坏也算不通过
  const ok = await bcrypt.compare(input.currentPassword, user.passwordHash).catch(() => false)
  if (!ok) {
    // 用 400，避免前端踢回登录页
    throw new AppError(400, '当前密码不正确', 'WRONG_PASSWORD')
  }
  // 成本 10，与注册保持一致
  const passwordHash = await bcrypt.hash(input.newPassword, 10)
  await prisma.user.update({
    where: { id: userId },
    // 只更新密码哈希
    data: { passwordHash }
  })
}
