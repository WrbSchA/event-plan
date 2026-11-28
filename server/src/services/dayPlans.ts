import { prisma } from '../lib/prisma'
import { AppError } from '../errors'
import { todayInChina } from '../lib/today'

// ── 返回给前端的形状
// 日期一律是 'YYYY-MM-DD' 字符串，接口层不传 Date，
// 免得时区在序列化时又参与一次运算

export type DayPlanItemDto = {
  id: number
  startTime: string   // '09:00'
  endTime: string     // '10:30'
  content: string
  // 是否已完成。由用户勾选，不由时间推算
  isDone: boolean
}

export type DayPlanDto = {
  id: number
  planDate: string    // 'YYYY-MM-DD'
  // 由后端算好，前端直接拿来决定"能不能编辑"
  editable: boolean
  items: DayPlanItemDto[]
}

// 列表用的摘要：不带明细，卡片上只显示日期和条数
export type DayPlanSummary = {
  id: number
  planDate: string
  itemCount: number
  firstStart: string | null
  lastEnd: string | null
  editable: boolean
}

// 数据库里读出来的形状，只喂给 toDto
type DayPlanRow = {
  id: number
  planDate: Date
  items: { id: number; startTime: string; endTime: string; content: string; isDone: boolean }[]
}

// Date → 'YYYY-MM-DD'
// ★ 这里 slice(0,10) 是**正确**的：plan_date 是 @db.Date，
//   读出来一定是 UTC 零点，前 10 位就是那一天。
//   （换成 @db.DateTime 的字段这样写就会在东八区凌晨差一天）
function toDateString(d: Date): string {
  return d.toISOString().slice(0, 10)
}

// 'YYYY-MM-DD' → 数据库里的 Date
// ★ 显式写 T00:00:00.000Z，不依赖 new Date('2026-11-27') 的解析规则。
//   结果一样（都是 UTC 零点），但读代码的人不用去查规范
function toDbDate(date: string): Date {
  return new Date(`${date}T00:00:00.000Z`)
}

function toDto(row: DayPlanRow, today: string): DayPlanDto {
  // 先转成字符串再比较，不要拿 Date 和 Date 比：
  // 两个 Date 对象用 === 比较的是引用，永远 false
  const planDate = toDateString(row.planDate)
  return {
    id: row.id,
    planDate,
    editable: planDate === today,
    items: row.items.map((it) => ({
      id: it.id,
      startTime: it.startTime,
      endTime: it.endTime,
      content: it.content,
      isDone: it.isDone
    }))
  }
}

// ─────────────────────────────────────────────────────────────
// 取某一天的整张表
// 没有这张表时返回 null，而不是抛 404：
// "今天还没排日程"是完全正常的状态，前端要能区分
// "没有"和"出错了"——前者画空态，后者画重试按钮
// ─────────────────────────────────────────────────────────────
export async function getByDate(userId: number, date: string) {
  const row = await prisma.dayPlan.findUnique({
    where: {
      // 复合唯一键：名字是 @@unique 的字段名拼起来的 userId_planDate
      userId_planDate: { userId, planDate: toDbDate(date) }
    },
    include: {
      // 按开始时间升序；sortOrder 只在时间完全相同时才起作用
      items: { orderBy: [{ startTime: 'asc' }, { sortOrder: 'asc' }] }
    }
  })

  if (!row) return null
  return toDto(row, todayInChina())
}

// ─────────────────────────────────────────────────────────────
// 重叠检测：排序后，只需要比"当前这条的开始"和"上一条的结束"
// 不排序就两两比，是 O(n²)，而且逻辑会写成一坨
// ─────────────────────────────────────────────────────────────
function assertNoOverlap(items: { startTime: string; endTime: string }[]) {
  // 字符串字典序 = 时间序（因为补零到 HH:mm），所以可以直接 localeCompare
  const sorted = [...items].sort((a, b) => a.startTime.localeCompare(b.startTime))

  for (let i = 1; i < sorted.length; i++) {
    // ! 非空断言：i >= 1 且 i < length，两个下标一定存在。
    //   web 端开了 noUncheckedIndexedAccess，server 端没开，
    //   但写上 ! 两边都不会报
    const prev = sorted[i - 1]!
    const cur = sorted[i]!

    // 例如 09:00-11:00 与 10:30-12:00：10:30 < 11:00 → 重叠
    // 边界相接（11:00-11:00）会走 start >= end 那条校验，不会走到这里
    if (cur.startTime < prev.endTime) {
      throw new AppError(
        400,
        `时间段重叠：${prev.startTime}-${prev.endTime} 和 ${cur.startTime}-${cur.endTime}`,
        'TIME_OVERLAP'
      )
    }
  }
}

// ─────────────────────────────────────────────────────────────
// 保存整张表（有就覆盖，没有就新建）
// ★ 用 PUT 的语义：整表替换，天然幂等。
//   同一个请求发两遍，结果和发一遍一样，不会多出一张表
// ─────────────────────────────────────────────────────────────
export async function save(
  userId: number,
  date: string,
  // ★ isDone 必须由前端带上来：
  //   这个接口是"整表替换"（先删光再重建），而 isDone 存在行上。
  //   不传的话，用户勾完 3 项、再改一个时间点保存，3 个勾全会消失。
  //   这不是 bug，是"整表替换"这个语义的必然结果 ——
  //   所以调用方必须把完整的一行交回来
  items: { startTime: string; endTime: string; content: string; isDone?: boolean }[]
) {
  // ★ 历史只读的唯一一道真门。
  //   前端隐藏按钮、禁用输入框都只是体验，这里不给过就是不给过
  if (date !== todayInChina()) {
    throw new AppError(403, '只有今天的日程可以修改', 'DAY_PLAN_LOCKED')
  }

  // 逐行校验区间。重叠检测假设每行本身合法，所以这一层要在它之前
  for (const it of items) {
    if (it.startTime >= it.endTime) {
      throw new AppError(
        400,
        `${it.startTime}-${it.endTime} 的结束时间必须晚于开始时间`,
        'INVALID_RANGE'
      )
    }
  }

  const planDate = toDbDate(date)

  // ── 空表 = 清空 = 删掉这张表
  // 为什么要这样：留下一个 0 项的空壳，列表里会出现一张"什么都不显示"的卡，
  // 用户点进去也没东西可看，不如直接不存在
  if (items.length === 0) {
    await prisma.dayPlan.deleteMany({ where: { userId, planDate } })
    return null
  }

  assertNoOverlap(items)

  // ★ 再排一次序再存：前端也可能没排（比如用接口直接调），
  //   存进去的顺序必须由服务端保证，而不是相信调用方
  const sorted = [...items].sort((a, b) => a.startTime.localeCompare(b.startTime))

  const row = await prisma.dayPlan.upsert({
    where: { userId_planDate: { userId, planDate } },
    // 不存在：连子表一起建
    create: {
      userId,
      planDate,
      items: {
        create: sorted.map((it, i) => ({
          startTime: it.startTime,
          endTime: it.endTime,
          content: it.content,
          // ?? false：老版本前端没传这个字段时，默认"未完成"，
          // 而不是让 Prisma 收到 undefined 再退回默认值（行为一样，但意图更清楚）
          isDone: it.isDone ?? false,
          sortOrder: i
        }))
      }
    },
    // 存在：先清空所有子行，再按新数据重建。
    // ★ 为什么不用 set：子表（有外键的那一侧）不支持 set，
    //   set 只用于多对多的隐式关系表。第五天标签那里踩过一次
    update: {
      items: {
        deleteMany: {},
        create: sorted.map((it, i) => ({
          startTime: it.startTime,
          endTime: it.endTime,
          content: it.content,
          isDone: it.isDone ?? false,
          sortOrder: i
        }))
      }
    },
    // upsert 也能 include，返回保存后的真实顺序（含新生成的 id）
    include: { items: { orderBy: [{ startTime: 'asc' }, { sortOrder: 'asc' }] } }
  })

  return toDto(row, todayInChina())
}

// ─────────────────────────────────────────────────────────────
// 勾选 / 取消勾选某一行
// ★ 只允许改"今天的"：历史表是只读的，这条规则在这里也要守，
//   不能只靠前端把圆圈换成灰的
// ─────────────────────────────────────────────────────────────
export async function toggleItem(userId: number, itemId: number, isDone: boolean) {
  // 先查所属的表：一次拿到"是不是我的"和"是哪一天"
  // ★ 为什么不直接用 updateMany({ where: { id, dayPlan: { userId } } })：
  //   那样只会得到 count === 0，无法区分"不是我的（404）"和
  //   "是过去的日子（403）"，前端提示不了准确原因
  const item = await prisma.dayPlanItem.findUnique({
    where: { id: itemId },
    select: { id: true, dayPlan: { select: { userId: true, planDate: true } } }
  })

  // 不存在 和 别人的东西 给同一个 404，不泄露"这条存在但不是你的"
  if (!item || item.dayPlan.userId !== userId) {
    throw new AppError(404, '日程项不存在', 'NOT_FOUND')
  }

  // plan_date 是 @db.Date，读出来是 UTC 零点，slice(0,10) 就是那一天
  if (toDateString(item.dayPlan.planDate) !== todayInChina()) {
    throw new AppError(403, '只有今天的日程可以勾选', 'DAY_PLAN_LOCKED')
  }

  await prisma.dayPlanItem.update({
    where: { id: itemId },
    data: { isDone }
  })
}

// ─────────────────────────────────────────────────────────────
// 列表（摘要）：卡片墙用，只取日期和条数
// ─────────────────────────────────────────────────────────────
export async function list(userId: number, page: number, size: number) {
  const today = todayInChina()

  // Promise.all 并行：两条查询互不依赖，串行等于白等一个往返
  const [rows, total] = await Promise.all([
    prisma.dayPlan.findMany({
      where: { userId },
      // 新的在前：用户最常看最近几天
      orderBy: { planDate: 'desc' },
      skip: (page - 1) * size,
      take: size,
      include: {
        // 只 select 两个时间字段：卡片上要显示 "09:00–18:30"，
        // 不需要 content，少传一份文本
        items: {
          orderBy: [{ startTime: 'asc' }],
          select: { startTime: true, endTime: true }
        }
      }
    }),
    prisma.dayPlan.count({ where: { userId } })
  ])

  const list: DayPlanSummary[] = rows.map((r) => {
    const planDate = toDateString(r.planDate)
    return {
      id: r.id,
      planDate,
      itemCount: r.items.length,
      // 已经按 startTime 排好，第一条就是最早、最后一条就是最晚
      firstStart: r.items.length ? r.items[0]!.startTime : null,
      lastEnd: r.items.length ? r.items[r.items.length - 1]!.endTime : null,
      editable: planDate === today
    }
  })

  return { list, total, page, size }
}

// ─────────────────────────────────────────────────────────────
// 删整张表（历史也能删）
// ★ 用 deleteMany 而不是 delete：
//   delete 找不到行会抛 P2025，变成 500；
//   deleteMany 返回 { count }，可以自己翻译成 404。
//   where 里带上 userId，顺手解决了越权（别人的表 count = 0）
// ─────────────────────────────────────────────────────────────
export async function remove(userId: number, id: number) {
  const res = await prisma.dayPlan.deleteMany({ where: { id, userId } })
  if (res.count === 0) {
    throw new AppError(404, '日程不存在', 'NOT_FOUND')
  }
}