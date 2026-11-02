import bcrypt from "bcryptjs";  //密码哈希库
import { prisma } from '../lib/prisma';  //数据库客户端
import { signToken } from '../lib/jwt'
import { AppError } from "../errors";   //带状态码的业务错误类
// type类型别名关键字
type PublicUser = {
  id: number
  email: string
  nickname: string
  createdAt: Date
}
// u:PublicUser运用别名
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
  // 转哈希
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
  // 用户不存在和密码错误返回同一个提示，不让攻击者试探出哪些邮箱注册过
  if (!user) {
    throw new AppError(401, '邮箱或密码不正确', 'INVALID_CREDENTIALS')
  }
  const ok = await bcrypt.compare(input.password, user.passwordHash).catch(() => false)
  if (!ok) {
    throw new AppError(401, '邮箱或密码不正确', 'INVALID_CREDENTIALS')
  }
  return { token: signToken(user.id), user: toPublicUser(user) }
}
// 解决刷新问题
export async function findMe(userId: number) {
  const user = await prisma.user.findUnique({ where: { id: userId } })
  if (!user) {
    throw new AppError(401, '账户不存在', 'UNAUTHENTTCATED')
  }
  return toPublicUser(user)
}