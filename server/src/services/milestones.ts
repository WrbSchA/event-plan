import { prisma } from '../lib/prisma'
import { AppError } from '../errors'

// ── 返回给前端的形状
// 日期是 'YYYY-MM-DD' 字符串，不是 Date —— 和 events / plans 同一套约定：
// 接口层不传 Date，时区就没有机会插一脚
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

// DATE 列读出来一定是 UTC 零点，前 10 位就是那一天
function toDateString(d: Date): string {
  return d.toISOString().slice(0, 10)
}

// 'YYYY-MM-DD' → Date。必须先拼成 UTC 零点再解析，
// 直接 new Date('2026-12-12') 在负时区会退一天
function toDbDate(s: string): Date {
  return new Date(`${s}T00:00:00.000Z`)
}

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

// 一次全取。为什么不按月查：
//   yearly 的条目要"每年都在同一天出现"，按月查就得先展开年份再比对，
//   SQL 里很别扭；而一个人一年也就十几条，全取回来在前端筛反而更简单
export async function listMilestones(userId: number): Promise<MilestoneItem[]> {
  const rows = await prisma.milestone.findMany({
    where: { userId },
    orderBy: [{ date: 'asc' }, { id: 'asc' }],
  })
  return rows.map(toItem)
}

export async function createMilestone(
  userId: number,
  input: CreateMilestoneInput,
): Promise<MilestoneItem> {
  const row = await prisma.milestone.create({
    data: {
      // userId 永远来自登录态，不从 body 取
      userId,
      title: input.title,
      date: toDbDate(input.date),
      note: input.note ?? null,
      yearly: input.yearly ?? false,
    },
  })
  return toItem(row)
}

export async function updateMilestone(
  userId: number,
  id: number,
  input: UpdateMilestoneInput,
): Promise<MilestoneItem> {
  // ★ 用 updateMany 而不是 update：
  //   update 只按 id 定位，改得到别人的数据；updateMany 的 where 里
  //   带 userId，改不到就是 count === 0，正好当"不存在"
  // ★ 用 spread 而不是给字段写 undefined：
  //   undefined 在 Prisma 里等于"跳过这个字段"，但写成 { title: undefined }
  //   在某些版本会抛类型错；spread 最稳，也最直白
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

  // updateMany 不回数据，再查一次拿最新值
  const row = await prisma.milestone.findFirst({ where: { id, userId } })
  if (!row) throw new AppError(404, '这条重要日子不存在')
  return toItem(row)
}

export async function deleteMilestone(userId: number, id: number): Promise<void> {
  // 同样带 userId：删别人的和"不存在"是一个结果
  const res = await prisma.milestone.deleteMany({ where: { id, userId } })
  if (res.count === 0) throw new AppError(404, '这条重要日子不存在')
}
