<!-- 注册 -->
<template>
  <div class="auth-wrap"><!-- 布局 -->
    <div class="auth-card"><!-- 卡片外观 -->
      <h1>创建账号</h1>
      <el-form label-position="top" @submit.prevent="onSubmit">
        <el-form-item lable="昵称">
          <!-- 双向绑定 -->
          <el-input v-model="form.nickname" placeholder="请输入昵称" maxlength="50"/>
        </el-form-item>
        <el-form-item lable="邮箱">
          <el-input v-model="form.email" placeholder="请输入邮箱" />
        </el-form-item>
        <el-form-item lable="密码">
          <!-- 输入内容为原点，显示“眼睛”图标，按回车直接提交 -->
          <el-input 
            v-model="form.password" 
            type="password"  
            show-password
            placeholder="至少8位"
            @keyup.enter="onSubmit"
          />
        </el-form-item>
          <el-button type="primary" :loading="submitting" style="width:100%" @click="onSubmit">
            注册
          </el-button>
      </el-form>
      <p class="switch">
        已有账号？<router-link to="/login">去登录</router-link>
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useAuthStore } from '@/stores/auth'

const router = useRouter()
const auth = useAuthStore()
// 创建响应式对象
const form = reactive({email: '',password: '',nickname: ''})
const submitting = ref(false)

async function onSubmit(){
  if(submitting.value) return
  // 上锁
  submitting.value = true
  try {
    await auth.register(form)
    // 弹出绿色成功提示
    ElMessage.success('注册成功')
    // 跳转首页（replace不会留下历史记录，后退回不到注册页，push会留下历史记录）
    router.replace('/')
  } catch{
    // 拦截器已经弹过错误提示，这里不用重复处理
  } finally {
    // 解锁
    submitting.value = false
  }
}

</script>

<style scoped>
.auth-wrap{
  min-height: 100vh;
  /* 居中 */
  display:grid;
  place-items: center;
  background: #f5f6f8;
}
.auth-card{
  width: 360px;
  padding: 32px;
  background: #fff;
  border-radius: 12px;
  border: 1px solid #e8e8ec;
}
h1{
  font-size:20px;
  font-weight: 500;
  margin:0 0 24px;
}
.switch{
  margin:16px 0 0;
  font-size: 13px;
  color:#888;
  text-align: center;
}
</style>