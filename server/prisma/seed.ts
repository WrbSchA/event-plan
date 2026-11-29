import { PrismaClient } from '@prisma/client'
const prisma = new PrismaClient()

// 这个脚本是最早期写的"全量演示数据"，现在事件字段变了，
// 它只剩一个作用：从零建一个 demo 账号 + 20 条事件，方便看渲染。
// 日常灌数据请用 seed-events.ts（它按邮箱填，可重复跑）
async function main() {
  const user = await prisma.user.create({
    data: {
      email: 'demo@example.com',
      passwordHash: 'seed-not-a-real-hash',
      nickname: 'Demo 用户',
    },
  })

  const tags = ['学习', '生活', '工作', '其他'] as const
  const moods = ['开心', '难过', '生气', '平静'] as const

  for (let i = 0; i < 20; i++) {
    // 每条往前推一天：20 条覆盖最近 20 天
    const d = new Date()
    d.setDate(d.getDate() - i)
    const pad = (n: number) => String(n).padStart(2, '0')
    const key = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

    await prisma.event.create({
      data: {
        userId: user.id,
        title: `示例事件 ${i + 1}`,
        content: '这是 seed 生成的假数据，用来验证列表渲染。',
        // @db.Date 列：给 UTC 零点，避免时区把日期挪一天
        startDate: new Date(`${key}T00:00:00.000Z`),
        // 每三条里有一条不带具体时间
        startTime: i % 3 === 0 ? null : `${pad(9 + (i % 8))}:00`,
        location: ['学校', '公司', '家'][i % 3]!,
        tag: tags[i % tags.length]!,
        mood: moods[i % moods.length]!,
        importance: (i % 5) + 1,
      },
    })
  }

  const plan = await prisma.plan.create({
    data: {
      userId: user.id,
      title: '三个月读完 12 本书',
      description: '每月 4 本，每周复盘一次。',
      startDate: new Date(),
      dueDate: new Date(Date.now() + 90 * 86400000),
      status: 'DOING',
    },
  })

  for (let i = 0; i < 3; i++) {
    await prisma.planStep.create({
      data: { planId: plan.id, content: `第 ${i + 1} 个月的书单`, sortOrder: (i + 1) * 10 },
    })
  }

  console.log('seed 完成：1 用户 / 20 事件 / 1 计划 / 3 步骤')
}

main()
  .catch((e) => { console.error(e); process.exit(1) })
  .finally(() => prisma.$disconnect())
