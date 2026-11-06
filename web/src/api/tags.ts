import { http } from './client'
//和后端 TagItem 一一对应
export interface TagItem {
  id: number
  name: string
  color: string
}
// 返回的是 { list: [...] }
// 因为后端统一用 { list } 包裹，这样以后要加分页/总数不用改返回类型
export const listTags = () => http.get<{ list: TagItem[] }>('/tags')

// 返回的是 { tag }，单个对象，和列表的 { list } 区分开
export const createTag = (input: { name: string; color?: string }) =>
  http.post<{ tag: TagItem }>('/tags', input)