import 'express-async-errors' // 必须是第一行：让 Express 4 接住 async 路由抛的错
import express from 'express'
import 'dotenv/config'
// cookie-parser 负责把请求头里的 Cookie 解析成 req.cookies 对象
import cookieParser from 'cookie-parser'
import authRoutes from './routes/auth'
import eventRoutes from './routes/events'
import tagRoutes from './routes/tags'
import planRoutes from './routes/plans'
import { errorHandler } from './middlewares/error'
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
app.use('/api/tags', tagRoutes)
app.use('/api/plans', planRoutes)
// 错误必须放在所有路由之后，前面任何一环抛错，最终都流到这里
app.use(errorHandler)

const port = Number(process.env.PORT ?? 3000)
app.listen(port, () => console.log(`API on http://localhost:${port}`))