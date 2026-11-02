<!-- 注册 -->
<template>
  <div class="auth-wrap">
    <div class="auth-card">
      <h1>创建账号</h1>
      <el-form label-position="top" @submit.prevent="onSubmit">
        <el-form-item lable="昵称">
          <el-input v-model="form.nickname" placeholder="请输入昵称" maxlength="50"/>
        </el-form-item>
        <el-form-item lable="邮箱">
          <el-input v-model="form.email" placeholder="请输入邮箱" />
        </el-form-item>
        <el-form-item lable="密码">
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
const form = reactive({email: '',password: '',nickname: ''})
const submitting = ref(false)

async function onSubmit(){
  if(submitting.value) return
  submitting.value = true
  try {
    await auth.register(form)
    ElMessage.success('注册成功')
    router.replace('/')
  } catch{
    // 拦截器已经弹过错误提示，这里不用重复处理
  } finally {
    submitting.value = false
  }
}

</script>

<style scoped>
.auth-wrap{
  min-height: 100vh;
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