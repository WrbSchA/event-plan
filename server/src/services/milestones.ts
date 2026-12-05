// 重要日子：增删改查
import { prisma } from '../lib/prisma'
import { AppError } from '../errors'

// 返回给前端的重要日子形状
export type MilestoneItem = {
  id: number
  title: string
  date: string
  note: string | null
  yearly: boolean
}

type Row = {
  id: number
  title: string
  date: Date
  note: string | null
  yearly: boolean
}

// Date 转 YYYY-MM-DD
function toDateString(d: Date): string {
  return d.toISOString().slice(0, 10)
}

// 字符串转数据库日期
function toDbDate(s: string): Date {
  return new Date(`${s}T00:00:00.000Z`)
}

// 转成出参
function toItem(m: Row): MilestoneItem {
  return {
    id: m.id,
    title: m.title,
    date: toDateString(m.date),
    note: m.note,
    yearly: m.yearly,
  }
}

export type CreateMilestoneInput = {
  title: string
  date: string
  note?: string | null
  yearly?: boolean
}

export type UpdateMilestoneInput = Partial<CreateMilestoneInput>

// 一次全取，前端自行筛选
export async function listMilestones(userId: number): Promise<MilestoneItem[]> {
  const rows = await prisma.milestone.findMany({
    where: { userId },
    orderBy: [{ date: 'asc' }, { id: 'asc' }],
  })
  return rows.map(toItem)
}

// 新建重要日子
export async function createMilestone(
  userId: number,
  input: CreateMilestoneInput,
): Promise<MilestoneItem> {
  const row = await prisma.milestone.create({
    data: {
      // userId 只从登录态取
      userId,
      title: input.title,
      date: toDbDate(input.date),
      note: input.note ?? null,
      yearly: input.yearly ?? false,
    },
  })
  return toItem(row)
}

// 更新重要日子
export async function updateMilestone(
  userId: number,
  id: number,
  input: UpdateMilestoneInput,
): Promise<MilestoneItem> {
  // updateMany 带 userId，避免越权
  const res = await prisma.milestone.updateMany({
    where: { id, userId },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.date !== undefined ? { date: toDbDate(input.date) } : {}),
      ...(input.note !== undefined ? { note: input.note } : {}),
      ...(input.yearly !== undefined ? { yearly: input.yearly } : {}),
    },
  })
  if (res.count === 0) throw new AppError(404, '这条重要日子不存在')

  // 再查一次拿最新值
  const row = await prisma.milestone.findFirst({ where: { id, userId } })
  if (!row) throw new AppError(404, '这条重要日子不存在')
  return toItem(row)
}

// 删除重要日子
export async function deleteMilestone(userId: number, id: number): Promise<void> {
  // 带 userId，越权即不存在
  const res = await prisma.milestone.deleteMany({ where: { id, userId } })
  if (res.count === 0) throw new AppError(404, '这条重要日子不存在')
}
