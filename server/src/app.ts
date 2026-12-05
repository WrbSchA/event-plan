// 后端入口：装配中间件、路由与前端产物
import 'express-async-errors' // 接住 async 路由抛出的错误
import path from 'node:path'
import fs from 'node:fs'
import express from 'express'
import 'dotenv/config'
// 解析请求头里的 Cookie
import cookieParser from 'cookie-parser'
import authRoutes from './routes/auth'
import eventRoutes from './routes/events'
import planRoutes from './routes/plans'
import { errorHandler } from './middlewares/error'
import dayPlanRoutes from './routes/dayPlans'
import milestoneRoutes from './routes/milestones'
import dayLogRoutes from './routes/dayLogs'
import reviewRoutes from './routes/review'
import summaryRoutes from './routes/summary'

// 创建应用实例
const app = express()

// 解析 JSON 请求体与 Cookie
app.use(express.json())
app.use(cookieParser())

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, time: new Date().toISOString() })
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
  // 关闭目录默认页
  app.use(express.static(WEB_DIST, { index: false }))

  // 单页应用兜底
  app.use((req, res, next) => {
    // 只处理页面请求
    if (req.method !== 'GET' && req.method !== 'HEAD') return next()
    // 接口路径不兜底
    if (req.path.startsWith('/api')) return next()
    res.sendFile(path.join(WEB_DIST, 'index.html'))
  })
} else {
  // 提示未构建前端
  console.warn('[web] 没有找到 web/dist，当前只提供 API。')
  console.warn('[web] 需要前端页面时执行：cd web && npm run build')
}

// 统一错误处理
app.use(errorHandler)

const port = Number(process.env.PORT ?? 3000)
app.listen(port, () => {
  console.log(`服务已启动：http://localhost:${port}`)
  if (hasWeb) console.log(`前端产物：${WEB_DIST}`)
})