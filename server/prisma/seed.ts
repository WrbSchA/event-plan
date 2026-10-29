import { PrismaClient } from '@prisma/client'
const prisma = new PrismaClient()

async function main() {
  const user = await prisma.user.create({
    data: {
      email: 'demo@example.com',
      passwordHash: 'seed-not-a-real-hash',
      nickname: 'Demo 用户',
    },
  })

  const tagSeeds = [
    { name: '工作', color: '#2563EB' },
    { name: '生活', color: '#1D9E75' },
    { name: '读书', color: '#BA7517' },
  ]
  const tags = []
  for (const t of tagSeeds) {
    tags.push(await prisma.tag.create({ data: { ...t, userId: user.id } }))
  }

  for (let i = 0; i < 20; i++) {
    await prisma.event.create({
      data: {
        userId: user.id,
        title: `示例事件 ${i + 1}`,
        content: '这是 seed 生成的假数据，用来验证列表渲染。',
        happenedAt: new Date(Date.now() - i * 86400000),
        category: i % 2 === 0 ? '工作' : '生活',
        importance: (i % 5) + 1,
        tags: { create: [{ tagId: tags[i % tags.length]!.id }] },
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

  console.log('seed 完成：1 用户 / 3 标签 / 20 事件 / 1 计划 / 3 步骤')
}

main()
  .catch((e) => { console.error(e); process.exit(1) })
  .finally(() => prisma.$disconnect())