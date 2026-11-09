<template>
  <section>
    <header class="head">
      <h2 class="title">事件</h2>
      <!-- 计数只在「加载完且没出错」时显示，否则会出现 0 条的错误暗示 -->
      <span v-if="!loading && !error" class="count">共 {{ total }} 条</span>
      <!-- margin-left: auto 把它推到最右，和标题分开 -->
      <el-button type="primary" style="margin-left: auto" @click="dialogVisible = true">
        新建事件
      </el-button>
    </header>

    <!-- ① loading：v-if / v-else-if 链从上往下匹配，只会命中一个分支 -->
    <div v-if="loading" class="panel">
      <!-- el-skeleton 是骨架屏，比一句「加载中」体验好得多 -->
      <el-skeleton :rows="5" animated />
    </div>

    <!-- ② error：有错误信息就显示错误态，并提供重试 -->
    <div v-else-if="error" class="panel state">
      <p class="state-title">加载失败了</p>
      <p class="state-tip">{{ error }}</p>
      <el-button @click="load">重试</el-button>
    </div>

    <!-- ③ empty：请求成功但一条都没有 -->
    <div v-else-if="list.length === 0" class="panel state">
      <p class="state-title">还没有记录</p>
      <p class="state-tip">记下第一件值得记住的事。</p>
      <el-button type="primary" @click="dialogVisible = true">新建第一条</el-button>
    </div>

    <!-- ④ success：template 不会渲染成真实标签，只是个逻辑包裹 -->
    <template v-else>
      <div class="rows">
        <!-- :key 用 id 而不是数组下标：下标在翻页时会重复，导致 Vue 复用错组件 -->
        <!-- ★ 路径是 /events/:id（复数，和路由表一致）
             写成 /event/101 不会被任何路由匹配，直接掉进最后的兜底规则
             { path: '/:pathMatch(.*)*', redirect: '/' }，所以你看到的是"跳到首页" -->
        <article v-for="item in list" :key="item.id" class="row" @click="router.push(`/events/${item.id}`)">
          <div class="row-main">
            <div class="row-head">
              <h3 class="row-title">{{ item.title }}</h3>
              <!-- :style 传对象，键名用驼峰；borderColor 会被转成 border-color -->
              <span
                v-for="t in item.tags"
                :key="t.id"
                class="tag"
                :style="{ color: t.color, borderColor: t.color }"
              >
                {{ t.name }}
              </span>
            </div>
            <!-- content 可能是 null，用 || 给个占位文案，避免渲染出空白 -->
            <p class="row-content">{{ item.content || '（无正文）' }}</p>
          </div>
          <div class="row-meta">
            <span>{{ formatDate(item.happenedAt) }}</span>
            <span v-if="item.category" class="cat">{{ item.category }}</span>
          </div>
        </article>
      </div>

      <!-- 只有一页时不显示分页器，省得用户疑惑「为什么点了没反应」 -->
      <div v-if="total > size" class="pager">
        <!-- current-change 回传的参数就是被点击的页码数字 -->
        <el-pagination
          layout="prev, pager, next"
          :current-page="page"
          :page-size="size"
          :total="total"
          background
          @current-change="goPage"
        />
      </div>
    </template>
    <!-- v-model 绑开关，@created 监听"建好了" -->
    <EventFormDialog v-model="dialogVisible" @saved="onCreated" />
  </section>
</template>

<script setup lang="ts">
// ref:Vue 的响应式引用——值变了界面自动更新,watch:Vue 的监听器——监视某个值，变了就执行回调
import { ref, watch } from 'vue'
// useRoute 读当前路由信息（含 query），useRouter 用来跳转 / 改地址,use 前缀 = Vue 组合式函数约定
import { useRoute, useRouter } from 'vue-router'
import { listEvents, type EventItem } from '@/api/events'
import EventFormDialog from '@/components/EventFormDialog.vue'
// 读
const route = useRoute()
// 写
const router = useRouter()

// 四个状态，缺一个就会在某种情况下白屏
const list = ref<EventItem[]>([])         // 数据
const total = ref(0)                      // 总数（分页器用）
const loading = ref(false)                // 加载中
const error = ref<string | null>(null)    // 错误信息，null 表示没出错

const page = ref(1)      // 当前页（从 URL 同步过来，不独立维护）
const size = ref(10)     // 每页条数
const dialogVisible=ref(false)

// URL 是唯一真相源：参数从 query 读，不在本地另存一份
function readQuery() {
  // Number(undefined) 是 NaN，Number("abc") 也是 NaN，所以要先判 NaN
  const p = Math.floor(Number(route.query.page))
  const s = Math.floor(Number(route.query.size))
  // 用户可能手改地址栏成 ?page=-5，这里做兜底，不让非法值传到后端
  page.value = Number.isFinite(p) && p >= 1 ? p : 1
  size.value = Number.isFinite(s) && s >= 1 && s <= 50 ? s : 10
}

async function load() {
  loading.value = true
  // 清空上一次错误
  error.value = null
  try {
    // 成功路径
    const data = await listEvents({ page: page.value, size: size.value })
    list.value = data.list
    total.value = data.total
    // 页码越界（手改 URL、或数据被删少了）：退回第一页
    // 不处理的话用户会看到「共 20 条」却显示「还没有记录」
    // 这页没数据，但是总共有数据，而且不是第一页就跳转到第一页
    if (data.list.length === 0 && data.total > 0 && page.value > 1) {
      goPage(1)
    }
  } catch (e) {
    // 拦截器已经弹过 toast，这里只负责把页面切到错误态
    // as 断言成"有 response 属性的对象"，才能访问。
    const err = e as { response?: { data?: { message?: string } } }
    error.value = err.response?.data?.message ?? '加载失败，请检查后端是否在运行'
    list.value = []
    total.value = 0
  } finally {
    // ★ 必须放 finally：放 try 里的话，一抛错 loading 永远是 true，页面永远转圈
    loading.value = false
  }
}

function goPage(p: number) {
  // replace 而不是 push：翻页不该在浏览器历史里堆 20 条记录
  // 用 push 的话，用户按后退键要按很多次才能回到上一页
  router.replace({ query: { ...route.query, page: String(p) } })
}
// 子组件只告诉我们"建好了"，怎么刷新由我们决定
function onCreated(){
  // 新事件按 happenedAt 倒序，一定落在第 1 页
  // 如果当前停在第 2 页，用户看不到它，会以为没保存成功
  if (page.value !==1){
    goPage(1)  // 改 URL → watch 触发 → load()，不用手动再调一次
  }else{
    load()   // 已经在第 1 页，直接重拉
  }  
}

// 监听 URL，URL 一变就重载。immediate 让首次进入也走这条路径
// 有它就不要写 onMounted(load)，否则首屏会请求两次
watch(
  () => [route.query.page, route.query.size],
  () => {
    readQuery()
    load()
  },
  { immediate: true },
)
// 格式化时间，传入 ISO 字符串，返回 YYYY-MM-DD HH:mm
function formatDate(iso: string) {
  const d = new Date(iso)
  // 把数字补成两位，（总长度2，不够在前面补0）
  const pad = (n: number) => String(n).padStart(2, '0')
  // +1是因为返回0-11月
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
</script>

<style scoped>
.head {
  display: flex;
  align-items: baseline;
  gap: 12px;
  margin-bottom: 20px;
}
.title {
  font-size: 20px;
  font-weight: 500;
  margin: 0;
}
.count {
  font-size: 13px;
  color: #999;
}
.panel {
  background: #fff;
  border: 1px solid #e8e8ec;
  border-radius: 12px;
  padding: 24px;
}
.state {
  text-align: center;
  padding: 48px 24px;
}
.state-title {
  font-size: 14px;
  font-weight: 500;
  margin: 0 0 6px;
}
.state-tip {
  font-size: 13px;
  color: #999;
  margin: 0 0 16px;
}
.rows {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.row {
  display: flex;
  justify-content: space-between;
  gap: 24px;
  padding: 16px 20px;
  background: #fff;
  border: 1px solid #e8e8ec;
  border-radius: 12px;
  /* ★ <article> 天生是普通文本容器，鼠标移上去是箭头，用户看不出这里能点
     cursor: pointer 才会变成"小手"，这是可点击卡片的最低成本提示 */
  cursor: pointer;
  /* 只写 border-color / box-shadow，不写 all —— all 会把所有属性都做成动画，
     包括布局属性，低端机上会掉帧 */
  transition: border-color 0.15s, box-shadow 0.15s;
}
/* hover 单独写一条规则，不挤在上面那条里：
   :hover 是"状态"，和基础样式混在一起会导致"移出鼠标后样式回不去"的错觉 */
.row:hover {
  border-color: #c7d2fe;
  box-shadow: 0 2px 8px rgba(37, 99, 235, 0.08);
}
.row-main {
  /* ★ 少了这一行，长文本会把整个卡片撑破，省略号永远不生效
     flex 子项默认 min-width: auto，意思是「不能小于内容宽度」 */
  min-width: 0;
}
.row-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}
.row-title {
  font-size: 14px;
  font-weight: 500;
  margin: 0;
  /* 单行三件套：不换行 + 溢出隐藏 + 省略号 */
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.tag {
  /* flex-shrink: 0 让标签不参与压缩，缩的只可能是标题 */
  flex-shrink: 0;
  font-size: 11px;
  padding: 1px 7px;
  border: 1px solid;
  border-radius: 10px;
}
.row-content {
  font-size: 13px;
  color: #777;
  line-height: 1.6;
  margin: 0;
  /* 多行截断：显示两行后加省略号 */
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.row-meta {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
  font-size: 12px;
  color: #999;
}
.cat {
  background: #f2f3f5;
  border-radius: 4px;
  padding: 1px 6px;
}
.pager {
  display: flex;
  justify-content: center;
  margin-top: 24px;
}
</style>
