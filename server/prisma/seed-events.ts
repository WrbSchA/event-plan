import { PrismaClient } from '@prisma/client'
const prisma = new PrismaClient()

const email = process.argv[2]
if (!email) {
  console.error('用法：npx tsx prisma/seed-events.ts 你的邮箱')
  process.exit(1)  // 退出码非0，表示失败
}

// 三元组数组：[标题，分类，重要度]
const samples: [string, string, number][] = [
  ['完成登录接口', '工作', 4],
  ['修好 Cookie 不生效的问题', '工作', 5],
  ['读完《代码整洁之道》第三章', '读书', 3],
  ['和产品对齐事件列表需求', '工作', 3],
  ['早上跑了 5 公里', '生活', 2],
  ['学会了 zod 的 coerce', '工作', 4],
  ['妈妈生日', '生活', 5],
  ['整理数据库表结构', '工作', 3],
  ['看了一部纪录片', '生活', 2],
  ['搞懂纵向切片到底是什么', '工作', 4],
  ['读完《人月神话》', '读书', 3],
  ['修了分页 total 对不上的 bug', '工作', 5],
  ['给桌面换了张壁纸', '生活', 1],
  ['写完了事件列表页', '工作', 4],
  ['第一次用 Prisma Studio 看数据', '工作', 2],
  ['去图书馆待了一下午', '生活', 2],
  ['读完一篇讲 JWT 的文章', '读书', 3],
  ['拒掉了一个没必要的会', '工作', 3],
  ['自己做了一顿番茄炒蛋', '生活', 1],
  ['复盘这周的计划', '工作', 4],
]

async function main() {
  // 先查出用户,findUnique 只能用在唯一字段上（email 有 @unique）
  const user = await prisma.user.findUnique({ where: { email } })
  if (!user) {
    throw new Error(`找不到用户 ${email} ，先用这个邮箱在网站上注册一个账号`)
  }
  // 幂等：先清空这个用户已有的事件，重复跑不会叠加成 40 条
  // event_tags 有 onDelete: Cascade，关联记录会跟着删掉
  await prisma.event.deleteMany({ where: { userId: user.id } })
  const tags = await Promise.all([
    prisma.tag.upsert({
      where: { userId_name: { userId: user.id, name: '工作' } },
      update: {},//已存在时什么都不该
      create: { userId: user.id, name: '工作', color: '#2563EB' }
    }),
    prisma.tag.upsert({
      where: { userId_name: { userId: user.id, name: '生活' } },
      update: {},
      create: { userId: user.id, name: '生活', color: '#1D9E75' }
    }),
    prisma.tag.upsert({
      where: { userId_name: { userId: user.id, name: '读书' } },
      update: {},
      create: { userId: user.id, name: '读书', color: '#BA7517' }
    }),
  ])
  const now = Date.now()

  for (let i = 0; i < samples.length; i++) {
    // ! 非空断言：索引一定在范围内，但 TS 不知道，需要告诉它
    const [title, tagName, importance] = samples[i]!
    const tag = tags.find((t) => t.name === tagName)

    await prisma.event.create({
      data: {
        userId: user.id,
        title,
        // i % 3 取余，每三条循环一次，制造三种长度的正文
        // 其中三分之一是超长文本，专门用来测列表的文本截断
        content:
          i % 3 === 0
            ? '这是一段故意写得很长的正文，用来验证列表里的文本截断效果。' +
            '真实场景里用户可能粘贴一整篇文章进来，如果不截断，一条记录会把整屏撑满。' +
            '所以列表页只显示两行，详情页才展开。'
            : i % 3 === 1
              ? null    // null 用来测「（无正文）」的兜底显示
              : '一句话的简短备注。',
        // 每条往前推 18 小时，20 条大约覆盖半个月，时间分布看起来才自然
        happenedAt: new Date(now - i * 18 * 3600 * 1000),
        category: tagName,   // 解构时叫 tagName，写库字段叫 category
        importance,
        tags: tag ? { create: [{ tagId: tag.id }] } : undefined
      }
    })
  }

  // 最后数一下，把结果打印出来，否则脚本跑完你完全不知道成没成
  const count = await prisma.event.count({ where: { userId: user.id } })
  console.log(`${email} 现在有 ${count} 条事件`)
}
main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
