import axios from 'axios'
import { ElMessage } from 'element-plus'

export const client = axios.create({
  baseURL: '/api',
  withCredentials: true,
  timeout: 10000,
})

client.interceptors.response.use(
  (res) => res.data,
  (err) => {
    const status = err.response?.status
    if (status === 401) {
      window.location.href = '/login'
    } else {
      ElMessage.error(err.response?.data?.message ?? '网络异常，请重试')
    }
    return Promise.reject(err)
  }
)