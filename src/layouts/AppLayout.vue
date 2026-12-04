<template>
  <div class="layout">
    <aside class="sidebar">
      <div class="brand">
        <div class="logo">
          <el-icon :size="18"><TrendCharts /></el-icon>
        </div>
        <div>
          <h1>区域经济指标</h1>
          <p>AREA · ECON · METRICS</p>
        </div>
      </div>

      <nav class="nav">
        <div
          v-for="item in navItems"
          :key="item.path"
          class="nav-item"
          :class="{ active: route.path === item.path }"
          @click="router.push(item.path)"
        >
          <el-icon :size="16"><component :is="item.icon" /></el-icon>
          <span>{{ item.label }}</span>
        </div>
      </nav>

      <div class="side-foot">
        <div class="row">
          <span>后端</span>
          <span class="mono">{{ apiTarget }}</span>
        </div>
        <div class="row">
          <span>身份来源</span>
          <span class="mono">X-User-Id</span>
        </div>
        <div class="row">
          <span>构建</span>
          <span class="mono">v0.1.0</span>
        </div>
      </div>
    </aside>

    <main class="main">
      <header class="topbar">
        <div class="crumb">
          <span class="eyebrow">区域经济运行指标服务</span>
          <span class="sep">/</span>
          <span class="current">{{ route.meta.title }}</span>
        </div>

        <div class="tools">
          <!--
            缓存命中率挂在顶栏而不是某个页面里，是因为它是"全局状态"：
            后端把计数放在 JVM 内存里，不管你从哪个页面发起的请求都累加到同一个计数器。
          -->
          <button class="chip clickable" :title="cacheFull || '点击刷新缓存命中率'" @click="loadCache">
            <el-icon :size="12"><Coin /></el-icon>
            <span class="mono">{{ cacheText }}</span>
          </button>

          <span class="chip" :class="health === true ? 'ok' : health === false ? 'bad' : ''">
            <i class="dot"></i>
            <span>{{ health === null ? '探测中' : health ? '服务正常' : '服务离线' }}</span>
          </span>

          <div class="user-picker">
            <span class="label">演示身份</span>
            <el-select
              :model-value="user.userId"
              size="default"
              style="width: 226px"
              :loading="user.loading"
              @update:model-value="onSwitch"
            >
              <el-option
                v-for="u in user.users"
                :key="u.id"
                :value="u.id"
                :label="u.displayName"
              >
                <div class="opt">
                  <span>{{ u.displayName }}</span>
                  <span class="opt-scope mono">{{ u.dataScope }}{{ u.regionCode ? ' / ' + u.regionCode : '' }}</span>
                </div>
              </el-option>
            </el-select>
          </div>

          <span v-if="user.me" class="chip key" :title="`缓存 key 里的权限指纹：${user.me.scopeKey}`">
            <el-icon :size="12"><Key /></el-icon>
            <span class="mono">{{ user.me.scopeKey }}</span>
          </span>
        </div>
      </header>

      <section class="content">
        <router-view v-slot="{ Component }">
          <component :is="Component" :key="route.path" />
        </router-view>
      </section>
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useUserStore } from '@/stores/user'
import { statApi } from '@/api/stat'
import { get } from '@/api/http'

const route = useRoute()
const router = useRouter()
const user = useUserStore()

const apiTarget = import.meta.env.VITE_API_TARGET || 'http://127.0.0.1:18080'
const health = ref<boolean | null>(null)
/** 原始返回是一长串（hit=9 miss=1 命中率=10.0% ... 防击穿=开启），顶栏放不下，只提命中率 */
const cacheFull = ref('')
const cacheText = computed(() => {
  const m = /命中率=([\d.]+%)/.exec(cacheFull.value)
  return m ? `缓存 ${m[1]}` : '缓存 --'
})

const navItems = [
  { path: '/dashboard', label: '概览大屏', icon: 'DataBoard' },
  { path: '/trend', label: '趋势分析', icon: 'TrendCharts' },
  { path: '/rank', label: '区域排行', icon: 'Histogram' },
  { path: '/yoy', label: '同比环比', icon: 'DataAnalysis' },
  { path: '/fact', label: '明细数据', icon: 'Tickets' },
  { path: '/import', label: '数据导入', icon: 'UploadFilled' },
  { path: '/export', label: '数据导出', icon: 'Download' },
  { path: '/base', label: '基础数据', icon: 'Files' },
  { path: '/security', label: '权限对比', icon: 'Lock' },
]

async function checkHealth() {
  try {
    const pong = await get<string>('/ping')
    health.value = String(pong).includes('pong')
  } catch {
    health.value = false
  }
}

async function loadCache() {
  try {
    cacheFull.value = await statApi.cacheStats()
  } catch {
    cacheFull.value = ''
  }
}

async function onSwitch(id: number) {
  try {
    await user.switchUser(id)
    // 各页面都在 watch user.version / userId，这里不用手动刷新
    ElMessage.success(`已切换为 ${user.me?.displayName}（${user.scopeLabel}）`)
  } catch {
    /* 错误提示已在 http 层统一处理 */
  }
}

/**
 * 401 的兜底：不是跳登录页（本项目没有登录），而是重新拉一次花名册，
 * 常见成因是 localStorage 里的 id 在后端库里已经不存在了。
 */
function onUnauthorized() {
  user.bootstrap().catch(() => {})
}

let timer: number | undefined

onMounted(async () => {
  window.addEventListener('ae:unauthorized', onUnauthorized)
  checkHealth()
  loadCache()
  timer = window.setInterval(checkHealth, 30_000)

  try {
    await user.bootstrap()
  } catch {
    /* 后端没起时页面仍要能打开，而不是白屏 */
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('ae:unauthorized', onUnauthorized)
  if (timer) window.clearInterval(timer)
})

// 切页面时顺手刷新一下健康状态，省得用户以为服务挂了
watch(() => route.path, checkHealth)
</script>

<style scoped>
.layout {
  display: flex;
  height: 100vh;
  overflow: hidden;
}

.sidebar {
  width: 226px;
  flex: 0 0 226px;
  display: flex;
  flex-direction: column;
  border-right: 1px solid var(--ae-border);
  background: linear-gradient(180deg, rgba(18, 28, 46, 0.96), rgba(8, 13, 23, 0.98));
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 20px 18px 16px;
}

.logo {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  display: grid;
  place-items: center;
  color: #fff;
  background: linear-gradient(135deg, #3d8bfd, #22d3ee);
  box-shadow: 0 6px 16px rgba(61, 139, 253, 0.35);
}

.brand h1 {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.5px;
}

.brand p {
  margin: 3px 0 0;
  font-size: 9px;
  letter-spacing: 1.6px;
  color: var(--ae-muted);
}

.nav {
  flex: 1;
  overflow-y: auto;
  padding: 6px 10px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 40px;
  padding: 0 12px;
  border-radius: 9px;
  cursor: pointer;
  color: var(--ae-text-2);
  font-size: 13px;
  transition: background 0.15s, color 0.15s;
  border: 1px solid transparent;
}

.nav-item:hover {
  background: rgba(61, 139, 253, 0.08);
  color: #fff;
}

.nav-item.active {
  color: #fff;
  background: linear-gradient(90deg, rgba(61, 139, 253, 0.24), rgba(61, 139, 253, 0.04));
  border-color: rgba(61, 139, 253, 0.35);
}

.side-foot {
  padding: 12px 16px 16px;
  border-top: 1px solid var(--ae-border);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.side-foot .row {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 11px;
  color: var(--ae-muted);
}

.main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.topbar {
  height: 60px;
  flex: 0 0 60px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 0 22px;
  border-bottom: 1px solid var(--ae-border);
  background: rgba(10, 16, 28, 0.72);
  backdrop-filter: blur(8px);
}

.crumb {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}

.eyebrow {
  font-size: 11px;
  letter-spacing: 1.4px;
  color: var(--ae-muted);
  text-transform: uppercase;
}

.sep {
  color: var(--ae-border-strong);
}

.current {
  font-size: 15px;
  font-weight: 600;
}

.tools {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: nowrap;
}

.chip.clickable {
  cursor: pointer;
  font-family: inherit;
}

.chip.clickable:hover {
  border-color: var(--ae-brand);
  color: #fff;
}

.user-picker {
  display: flex;
  align-items: center;
  gap: 8px;
}

.user-picker .label {
  font-size: 11px;
  color: var(--ae-muted);
}

.opt {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
}

.opt-scope {
  color: var(--ae-muted);
  font-size: 11px;
}

.content {
  flex: 1;
  overflow-y: auto;
  padding: 20px 22px 44px;
}

@media (max-width: 1180px) {
  .eyebrow,
  .sep,
  .chip.key {
    display: none;
  }
}

@media (max-width: 980px) {
  .sidebar {
    display: none;
  }
  .content {
    padding: 14px;
  }
}
</style>
