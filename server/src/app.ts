import 'express-async-errors' // 必须是第一行：让 Express 4 接住 async 路由抛的错
import path from 'node:path'
import fs from 'node:fs'
import express from 'express'
import 'dotenv/config'
// cookie-parser 负责把请求头里的 Cookie 解析成 req.cookies 对象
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

// 一个对象，代表整个 Web 应用
const app = express()

// 全局中间件，顺序有意义：先解析 body，再解析 cookie
// 后面的路由才能拿到 req.body 和 req.cookies
app.use(express.json())
app.use(cookieParser())

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, time: new Date().toISOString() })
})

app.use('/api/auth', authRoutes)
app.use('/api/events', eventRoutes)
app.use('/api/plans', planRoutes)
app.use('/api/day-plans', dayPlanRoutes)
app.use('/api/milestones', milestoneRoutes)
app.use('/api/day-logs', dayLogRoutes)
app.use('/api/review', reviewRoutes)
app.use('/api/summary', summaryRoutes)

// ── API 的 404，必须是 JSON
// 不写这一段的话，/api/nope 会走到 Express 内置 404，返回一段 HTML：
//   <pre>Cannot GET /api/nope</pre>
// 前端 axios 拿到 HTML，JSON.parse 失败，报「Unexpected token '<'」，
// 而你从报错信息里完全看不出"是路径写错了"
app.use('/api', (_req, res) => {
  res.status(404).json({ code: 'NOT_FOUND', message: '接口不存在' })
})

// ── 前端产物目录
// tsconfig 里是 CommonJS（package.json 的 "type": "commonjs"），所以 __dirname 可用。
// 如果哪天改成 ESM，这里要换成 fileURLToPath(import.meta.url)。
// ★ 为什么 '../../' 在两种模式下都对：
//    tsx 跑 src/app.ts  → __dirname = server/src  → ../../ → 项目根
//    node 跑 dist/app.js → __dirname = server/dist → ../../ → 项目根
//   两种都在 server 下一层，所以相对路径相同
const WEB_DIST = path.resolve(__dirname, '../../web/dist')
const hasWeb = fs.existsSync(path.join(WEB_DIST, 'index.html'))

if (hasWeb) {
  // index: false 让 "/" 也走下面的兜底，
  // 这样"返回 index.html"只有一处实现，将来要注入东西只改一个地方
  app.use(express.static(WEB_DIST, { index: false }))

  // ── SPA 兜底
  // 用中间件而不是 app.get('*', ...)：
  //   Express 4 的 '*' 能跑，但 Express 5 换了路径匹配库，'*' 会直接启动失败。
  //   中间件写法不依赖路径语法，跨版本安全
  app.use((req, res, next) => {
    // 只处理页面请求。POST /api/xxx 这种不该返回 HTML
    if (req.method !== 'GET' && req.method !== 'HEAD') return next()
    // 保险：API 路径一律不兜底（上面的 API 404 已经处理过了）
    if (req.path.startsWith('/api')) return next()
    res.sendFile(path.join(WEB_DIST, 'index.html'))
  })
} else {
  // 没有产物时不要静默失败：明确告诉开发者"你还没 build"
  console.warn('[web] 没有找到 web/dist，当前只提供 API。')
  console.warn('[web] 需要前端页面时执行：cd web && npm run build')
}

// 错误必须放在所有路由之后，前面任何一环抛错，最终都流到这里
app.use(errorHandler)

const port = Number(process.env.PORT ?? 3000)
app.listen(port, () => {
  console.log(`服务已启动：http://localhost:${port}`)
  if (hasWeb) console.log(`前端产物：${WEB_DIST}`)
})