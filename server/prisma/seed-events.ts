import { PrismaClient } from '@prisma/client'
const prisma = new PrismaClient()

const email = process.argv[2]
if (!email) {
  console.error('用法：npx tsx prisma/seed-events.ts 你的邮箱')
  process.exit(1) // 退出码非 0，表示失败
}

// ─────────────────────────────────────────────────────────────
// 种子数据的设计原则：覆盖"所有渲染分支"，而不是只堆数量
// 下面每一条都对应界面上的一个分支，删掉哪条就有一处没法验证
// ─────────────────────────────────────────────────────────────

type Seed = {
  title: string
  content: string | null
  // 相对今天的天数偏移：0 = 今天，-1 = 昨天，2 = 后天，-3 = 三天前
  dayOffset: number
  startTime: string | null
  // 跨天事件：结束日相对今天的偏移（不填就是单日）
  endDayOffset?: number
  endTime?: string | null
  location: string
  tag: '学习' | '生活' | '工作' | '其他'
  mood: '开心' | '难过' | '生气' | '平静'
  importance: number
}

const seeds: Seed[] = [
  // ① 今天 + 时间段：验证"14:00–16:30"的显示
  {
    title: '数模集训第一天',
    content: '上午讲模型假设，下午分组做第一问。组里两个人没来，进度有点慢。',
    dayOffset: 0,
    startTime: '14:00',
    endTime: '16:30',
    location: '学校图书馆三楼',
    tag: '学习',
    mood: '开心',
    importance: 4,
  },
  // ② 今天 + 只有时间点（没有结束时间）：验证显示"09:30"而不是"09:30–"
  {
    title: '和导师确认开题方向',
    content: null,
    dayOffset: 0,
    startTime: '09:30',
    location: '学院楼 402',
    tag: '学习',
    mood: '平静',
    importance: 5,
  },
  // ③ 昨天 + 跨天（占 3 天）：验证列表显示"11月26日 – 11月28日"，日历占满三格
  {
    title: '去上海出差',
    content: '第一天见客户，第二天整理需求，第三天返程。',
    dayOffset: -1,
    startTime: '08:00',
    endDayOffset: 1,
    endTime: '18:00',
    location: '公司',
    tag: '工作',
    mood: '平静',
    importance: 5,
  },
  // ④ 只有日期、没有具体时间：验证"没填时间"的事件怎么显示
  {
    title: '体检',
    content: null,
    dayOffset: -2,
    startTime: null,
    location: '公司',
    tag: '生活',
    mood: '平静',
    importance: 3,
  },
  // ⑤ 长标题 + 超长详情：验证左侧卡片的省略号和右侧详情面板的换行。
  //    标题现在上限 25 字，这条写 24 字刚好压着上限，用来试极端截断
  {
    title: '把事件时间改成区间并固定四类标签',
    content:
      '这是一段故意写得很长的详情，用来验证详情面板的换行和高度。' +
      '真实场景里用户可能粘贴一整篇文章进来。列表里只显示两行，详情页才完整展开，' +
      '所以这一段在左侧卡片上应该被截断，在右侧面板里应该正常换行。',
    dayOffset: -3,
    startTime: '21:16',
    location: '家',
    tag: '学习',
    mood: '开心',
    importance: 4,
  },
  // ⑥ 空详情：验证"详情"这一块整段不渲染（不留一个空标题）
  {
    title: '把阳台的花浇了一遍',
    content: null,
    dayOffset: -4,
    startTime: null,
    location: '家',
    tag: '生活',
    mood: '开心',
    importance: 1,
  },
  // ⑦ 生气 + 重要度高
  {
    title: '数据库迁移把外键删漏了',
    content: 'Prisma 生成的迁移里删了 events 的外键却没加回来，排查了半小时。',
    dayOffset: -5,
    startTime: '10:20',
    location: '公司',
    tag: '工作',
    mood: '生气',
    importance: 4,
  },
  // ⑧ 难过
  {
    title: '养了半年的猫生病了',
    content: '带去宠物医院，说是肠胃炎，要观察三天。',
    dayOffset: -6,
    startTime: '19:40',
    location: '家',
    tag: '生活',
    mood: '难过',
    importance: 5,
  },
  // ⑨ 「其他」标签：验证四个标签都出现过
  {
    title: '整理了一下桌面文件',
    content: null,
    dayOffset: -7,
    startTime: null,
    location: '家',
    tag: '其他',
    mood: '平静',
    importance: 1,
  },
  // ⑩ 跨两天的短事件
  {
    title: '校运会志愿者',
    content: '负责检录，站了一整天。',
    dayOffset: -9,
    startTime: '07:30',
    endDayOffset: -8,
    endTime: '17:00',
    location: '学校',
    tag: '其他',
    mood: '开心',
    importance: 2,
  },
  // ⑪ 学习 + 同一天的时间段
  {
    title: '刷完《计算机网络》第三章',
    content: 'TCP 三次握手那节看了两遍，还是记不住状态机。',
    dayOffset: -11,
    startTime: '20:00',
    endTime: '22:00',
    location: '学校',
    tag: '学习',
    mood: '平静',
    importance: 3,
  },
  // ⑫ 工作 + 只有日期
  {
    title: '月度复盘会',
    content: '讨论了下一阶段的排期，我被分到了数据看板。',
    dayOffset: -13,
    startTime: null,
    location: '公司',
    tag: '工作',
    mood: '平静',
    importance: 3,
  },
]

// 相对今天算出一个 'YYYY-MM-DD'。
// ★ 必须用本地年月日拼，不能用 toISOString().slice(0,10)：
//   东八区晚上 8 点之后，UTC 已经是"明天"，直接切会整体错一天
function dateKey(offset: number): string {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// 'YYYY-MM-DD' → Date（UTC 零点）。
// start_date 是 @db.Date 列，Prisma 期望"日期"而不是"时刻"，
// 用 UTC 零点是为了和接口层的 dateOnly 转换保持一致
function toDate(key: string): Date {
  return new Date(`${key}T00:00:00.000Z`)
}

async function main() {
  // findUnique 只能用在唯一字段上（email 有 @unique）
  const user = await prisma.user.findUnique({ where: { email } })
  if (!user) {
    throw new Error(`找不到用户 ${email}，先用这个邮箱在网站上注册一个账号`)
  }

  // 幂等：先清空这个用户已有的事件，重复跑不会叠加
  await prisma.event.deleteMany({ where: { userId: user.id } })

  for (const s of seeds) {
    await prisma.event.create({
      data: {
        userId: user.id,
        title: s.title,
        content: s.content,
        startDate: toDate(dateKey(s.dayOffset)),
        startTime: s.startTime,
        // 只有给了 endDayOffset 才是跨天；否则 endDate 留 null
        endDate: s.endDayOffset === undefined ? null : toDate(dateKey(s.endDayOffset)),
        endTime: s.endTime ?? null,
        location: s.location,
        tag: s.tag,
        mood: s.mood,
        importance: s.importance,
      },
    })
  }

  // 最后数一下并打印，否则脚本跑完你完全不知道成没成
  const count = await prisma.event.count({ where: { userId: user.id } })
  console.log(`${email} 现在有 ${count} 条事件`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
