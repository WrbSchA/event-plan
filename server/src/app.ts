// 后端入口：装配中间件、路由与前端产物
import 'express-async-errors' // 接住 async 路由抛出的错误
import path from 'node:path'
import fs from 'node:fs'
import express from 'express'
import 'dotenv/config'
// 解析请求头里的 Cookie
import cookieParser from 'cookie-parser'
// 响应压缩：JS/CSS 这类文本压缩率通常在 70% 以上
import compression from 'compression'
import authRoutes from './routes/auth'
import eventRoutes from './routes/events'
import planRoutes from './routes/plans'
import { errorHandler } from './middlewares/error'
import dayPlanRoutes from './routes/dayPlans'
import milestoneRoutes from './routes/milestones'
import dayLogRoutes from './routes/dayLogs'
import reviewRoutes from './routes/review'
import summaryRoutes from './routes/summary'
import { prisma } from './lib/prisma'

// 部署脚本会把当前提交号写进 server/.version，用来核对线上跑的是哪一版
const VERSION_FILE = path.resolve(__dirname, '../.version')
const APP_VERSION = (() => {
  try {
    return fs.readFileSync(VERSION_FILE, 'utf8').trim() || 'unknown'
  } catch {
    return 'unknown'
  }
})()

// 创建应用实例
const app = express()

// 解析 JSON 请求体与 Cookie
app.use(express.json())
app.use(cookieParser())

// 压缩响应：放在静态资源之前，js/css/html/json 都会走 gzip
// 1KB 以下不压缩，不值得；图片、woff 这类本身已压缩的格式会自动跳过
app.use(compression({ threshold: 1024 }))

// 健康检查：区分「进程活着」和「数据库通了」，运维和部署脚本都靠它判断
app.get('/api/health', async (_req, res) => {
  const startedAt = Date.now()
  let db: 'up' | 'down' = 'up'
  let dbError: string | undefined
  try {
    // 最轻的一次真实查询，连不上会直接抛
    await prisma.$queryRaw`SELECT 1`
  } catch (e) {
    db = 'down'
    dbError = e instanceof Error ? e.message : String(e)
  }
  // 数据库不通返回 503，让监控能直接识别
  res.status(db === 'up' ? 200 : 503).json({
    ok: db === 'up',
    db,
    dbError,
    version: APP_VERSION,
    uptime: Math.round(process.uptime()),
    ms: Date.now() - startedAt,
    time: new Date().toISOString(),
  })
})

// 挂载各业务路由
app.use('/api/auth', authRoutes)
app.use('/api/events', eventRoutes)
app.use('/api/plans', planRoutes)
app.use('/api/day-plans', dayPlanRoutes)
app.use('/api/milestones', milestoneRoutes)
app.use('/api/day-logs', dayLogRoutes)
app.use('/api/review', reviewRoutes)
app.use('/api/summary', summaryRoutes)

// 未匹配的接口返回 404
app.use('/api', (_req, res) => {
  res.status(404).json({ code: 'NOT_FOUND', message: '接口不存在' })
})

// 前端构建产物目录
const WEB_DIST = path.resolve(__dirname, '../../web/dist')
const hasWeb = fs.existsSync(path.join(WEB_DIST, 'index.html'))

if (hasWeb) {
  app.use(
    express.static(WEB_DIST, {
      // 关闭目录默认页
      index: false,
      // 缓存策略：入口 HTML 每次回源，带 hash 的资源永久缓存
      setHeaders(res, filePath) {
        // Windows 下分隔符是反斜杠，统一后再判断
        const normalized = filePath.replace(/\\/g, '/')

        // Vite 输出到 assets/ 的文件名带内容 hash，内容一变名字就变，可以永久缓存
        if (normalized.includes('/assets/')) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
          return
        }

        // index.html 引用的是带 hash 的文件名，它自己绝不能被缓存，
        // 否则浏览器会一直加载上一版的 js，部署了新版本也看不到
        if (normalized.endsWith('.html')) {
          res.setHeader('Cache-Control', 'no-cache, must-revalidate')
          return
        }

        // 其余文件（favicon、manifest 等）每次验证，避免换图标不生效
        res.setHeader('Cache-Control', 'no-cache')
      },
    }),
  )

  // 单页应用兜底：只兜「看起来像前端路由」的路径
  app.use((req, res, next) => {
    // 只处理页面请求
    if (req.method !== 'GET' && req.method !== 'HEAD') return next()
    // 接口路径不兜底
    if (req.path.startsWith('/api')) return next()
    // 带扩展名的是静态文件，找不到就该 404。
    // 否则 /sw.js 会返回 200 + HTML，将来做版本检测时会被骗过去
    if (path.extname(req.path)) {
      res.status(404).type('text/plain').send('Not Found')
      return
    }
    // 前端路由一律返回入口页，并明确不缓存。
    // 注意：sendFile 没有 setHeaders 选项（那是 express.static 的），只能传 headers
    res.sendFile(path.join(WEB_DIST, 'index.html'), {
      headers: { 'Cache-Control': 'no-cache, must-revalidate' },
    })
  })
} else {
  // 提示未构建前端
  console.warn('[web] 没有找到 web/dist，当前只提供 API。')
  console.warn('[web] 需要前端页面时执行：cd web && npm run build')
}

// 统一错误处理
app.use(errorHandler)

const port = Number(process.env.PORT ?? 3000)

// 启动前先等数据库：MySQL 通常比 Node 起得慢，
// 不等待的话，服务起来后的前几十秒所有接口都会报「连不上数据库」
async function waitForDatabase(): Promise<void> {
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      await prisma.$connect()
      console.log('[db] 连接成功')
      return
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      if (attempt === 5) {
        // 数据库没起也照常提供 API，让 /api/health 如实报 down，
        // 而不是让整个进程退出、连健康检查都拿不到
        console.error(`[db] 5 次连接均失败：${msg}`)
        return
      }
      console.warn(`[db] 第 ${attempt} 次连接失败，1 秒后重试`)
      await new Promise((r) => setTimeout(r, 1000))
    }
  }
}

waitForDatabase().then(() => {
  app.listen(port, () => {
    console.log(`服务已启动：http://localhost:${port}`)
    if (hasWeb) console.log(`前端产物：${WEB_DIST}`)
  })
})