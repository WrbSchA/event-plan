import { Prisma } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { AppError } from '../errors'

export type TagItem = {
  id: number
  name: string
  color: string
}
// Promise代表未来值的对象
export async function listTags(userId: number): Promise<TagItem[]> {
  // select 和 include 的区别：
  //   include —— 拿全部字段，再把关联表带进来
  //   select  —— 只拿点名的字段，其余一概不要
  // 这里只要三列，用 select 更省带宽，也让返回结构一眼看得懂
  // Prisma 的"查询多条记录"方法——从数据库的 Tag 表里取出所有符合条件的行。
  return prisma.tag.findMany({
    where: { userId },        // ★ 这不是筛选，是权限边界(只传userId的标签，不传其他用户的)
    orderBy: { id: 'asc' },   // 固定顺序，避免下拉框每次打开顺序都变
    select: { id: true, name: true, color: true },
  })
}

export type CreateTagInput = {
  name: string
  color?: string
}

export async function createTag(userId: number, input: CreateTagInput): Promise<TagItem> {
  try {
    return await prisma.tag.create({
      data: {
        // userId 来自登录态，永远不从 req.body 取，否则能往别人账号里塞标签
        userId,
        name: input.name,
        // 不传 color 就交给 schema 的默认值 #2563EB（传 undefined 才会用默认值，传 null 会报错）
        color: input.color,
      },
      select: { id: true, name: true, color: true },
    })
  } catch (e) {
    // @@unique([userId, name]) 撞车时 Prisma 抛 P2002，翻译成业务错误交给前端提示
    // 只靠"先查再建"挡不住并发：两个请求同时查到不存在，然后都去插入
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      throw new AppError(409, '这个标签名已经用过了', 'TAG_EXISTS')
    }
    throw e
  }
}