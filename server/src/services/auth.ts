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

//修改资料（昵称）
export async function updateProfile(
  userId: number,
  input: { nickname: string }
) {
  // ★ 为什么先查再改：
  //   prisma.user.update 在 id 不存在时会抛 P2025（Record to update not found），
  //   那不是 AppError，error 中间件认不出来，直接回 500「服务器开小差了」。
  //   用户看到的是"服务器坏了"，实际只是 token 里的账号已被删。
  //   先查一次，就能把它翻译成 401，让前端把人踢回登录页
  const exists = await prisma.user.findUnique({ where: { id: userId } })
  if (!exists) {
    throw new AppError(401, "账户不存在，请重新登录", 'UNAUTHENTICATED')
  }

  const user = await prisma.user.update({
    where: { id: userId },
    // 只写这一列。千万别写成 data: input ——
    // 那样前端多传一个 passwordHash 字段就能直接改掉密码哈希
    data: { nickname: input.nickname }
  })
  // ★ 必须过 toPublicUser：返回值里不能带 passwordHash
  return toPublicUser(user)
}

//修改密码
export async function changePassword(
  userId: number,
  input: { currentPassword: string; newPassword: string }
) {
  const user = await prisma.user.findUnique({ where: { id: userId } })
  if (!user) {
    throw new AppError(401, '账户不存在，请重新登录', 'UNAUTHENTICATED')
  }
  // ★ 用 bcrypt.compare 而不是"把明文哈希一遍再和库里比"：
  //   哈希里带随机盐，同一个密码每次算出来都不一样，比字符串永远不相等
  // .catch(() => false)：库里存的哈希如果格式损坏，compare 会抛错，
  //   这里把它当成"密码不对"，而不是变成 500
  const ok = await bcrypt.compare(input.currentPassword, user.passwordHash).catch(() => false)
  if (!ok) {
    // ★ 用 400 不是 401：401 会被前端拦截器抓住直接跳登录页，
    //   用户只是打错了当前密码，不应该被踢出登录状态
    throw new AppError(400, '当前密码不正确', 'WRONG_PASSWORD')
  }
  // 成本 10，和 register 里保持一致。改了这里，以后这个账号登录会变慢
  const passwordHash = await bcrypt.hash(input.newPassword, 10)
  await prisma.user.update({
    where: { id: userId },
    // ★ 只更新哈希。这里不需要、也不能动 signToken ——
    //   JWT 里只存了 userId，跟密码无关，所以改完密码当前会话依然有效。
    //   代价是"其他设备也不会掉线"，见文末进阶说明
    data: { passwordHash }
  })
}
