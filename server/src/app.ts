import 'express-async-errors' // 必须是第一行：让 Express 4 接住 async 路由抛的错
import express from 'express'
import 'dotenv/config'
import cookieParser from 'cookie-parser'
import authRoutes from './routes/auth'
import { errorHandler } from './middlewares/error'
// 一个对象，代表整个 Web 应用
const app = express()
app.use(express.json())
app.use(cookieParser())

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, time: new Date().toISOString() })
})

app.use('/api/auth', authRoutes)

app.use(errorHandler)

const port = Number(process.env.PORT ?? 3000)
app.listen(port, () => console.log(`API on http://localhost:${port}`))