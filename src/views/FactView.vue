<template>
  <div class="page">
    <PageHead
      title="明细数据"
      desc="事实表 48.96 万行的分页查询。这一页是全项目最直接的权限证据：同一个 URL、同一个页码，换成不同身份，total 就变了。"
    >
      <el-button :icon="Refresh" :loading="loading" @click="load">刷新</el-button>
    </PageHead>

    <!-- 身份条：把"现在是谁、能看到多少"直接摆在数据上面 -->
    <div class="panel id-bar">
      <div class="id-left">
        <div class="avatar">{{ (user.me?.displayName || '?').slice(0, 1) }}</div>
        <div>
          <div class="id-name">
            {{ user.me?.displayName || '未识别' }}
            <span class="mono id-user">@{{ user.me?.username }}</span>
          </div>
          <div class="hint">
            数据范围 <b>{{ user.me?.dataScope || '--' }}</b>
            <template v-if="user.me?.regionCode"> · 辖区 <b class="mono">{{ user.me.regionCode }}</b></template>
            · 权限指纹 <b class="mono">{{ user.me?.scopeKey }}</b>
          </div>
        </div>
      </div>

      <div class="id-right">
        <div class="metric">
          <span class="k">可见总行数</span>
          <span class="v mono">{{ fmtNumber(total, 0) }}</span>
        </div>
        <div class="metric">
          <span class="k">全表</span>
          <span class="v mono muted">{{ fmtNumber(FULL_FACT_ROWS, 0) }}</span>
        </div>
        <div class="metric">
          <span class="k">占比</span>
          <span class="v mono" :class="ratioClass">{{ ratioText }}</span>
        </div>
        <div class="metric">
          <span class="k">本次耗时</span>
          <span class="v mono">{{ ms }} ms</span>
        </div>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head">
        <span class="panel-title">fact_indicator_value</span>
        <div class="head-tools">
          <span class="chip">第 {{ page }} / {{ pages }} 页</span>
          <el-select v-model="size" style="width: 120px" @change="onSizeChange">
            <el-option v-for="s in sizeOptions" :key="s" :label="`${s} 条/页`" :value="s" />
          </el-select>
        </div>
      </div>

      <el-table :data="rows" v-loading="loading" height="520" stripe>
        <el-table-column prop="id" label="ID" width="100">
          <template #default="{ row }"><span class="mono">{{ row.id }}</span></template>
        </el-table-column>
        <el-table-column prop="regionCode" label="区域编码" width="120">
          <template #default="{ row }"><span class="mono">{{ row.regionCode }}</span></template>
        </el-table-column>
        <el-table-column prop="indicatorCode" label="指标编码" width="130">
          <template #default="{ row }"><span class="mono">{{ row.indicatorCode }}</span></template>
        </el-table-column>
        <el-table-column prop="periodCode" label="周期" width="120">
          <template #default="{ row }"><span class="mono">{{ row.periodCode }}</span></template>
        </el-table-column>
        <el-table-column prop="periodType" label="类型" width="80" align="center">
          <template #default="{ row }">
            <el-tag size="small" effect="plain">{{ row.periodType }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="指标值" align="right" min-width="150">
          <template #default="{ row }">
            <span class="num-cell">{{ fmtNumber(row.indicatorValue) }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="dataSource" label="数据来源" min-width="120" show-overflow-tooltip />
        <el-table-column prop="updateTime" label="更新时间" min-width="170">
          <template #default="{ row }"><span class="mono hint">{{ row.updateTime || '--' }}</span></template>
        </el-table-column>
      </el-table>

      <div class="pager">
        <el-pagination
          v-model:current-page="page"
          :page-size="size"
          :page-count="pages"
          layout="prev, pager, next, jumper"
          background
          @current-change="load"
        />
      </div>

      <p class="hint foot-note">
        total 是 <b>COUNT 在权限过滤之后</b> 数的行数。如果两个插件顺序反了（分页在权限前），
        数据仍然是对的、只有 total 虚高 —— 所以这个数字比页面上任何一行数据都更值得盯。
        <br />
        想亲眼验证：点右上角把身份换成 admin，同一个页码的 total 会从
        {{ fmtNumber(total, 0) }} 变成 489,600。
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { Refresh } from '@element-plus/icons-vue'
import PageHead from '@/components/PageHead.vue'
import { factApi } from '@/api/files'
import { useUserStore } from '@/stores/user'
import type { FactRow } from '@/api/types'
import { fmtNumber } from '@/utils/format'

const user = useUserStore()

/**
 * 全表行数写死在这里，是为了做个"对照组"。
 * 489,600 = 150 区域 × 12 个叶子指标 × 272 个周期（2011–2026 的 16 年 + 64 季 + 192 月）。
 * 它同时也是冒烟测试里的基线数字。
 */
const FULL_FACT_ROWS = 489_600

const sizeOptions = [20, 50, 100, 200]

const page = ref(1)
const size = ref(20)
const total = ref(0)
const pages = ref(0)
const rows = ref<FactRow[]>([])
const loading = ref(false)
const ms = ref(0)

const ratioText = computed(() => {
  if (!total.value) return '0%'
  return `${((total.value / FULL_FACT_ROWS) * 100).toFixed(total.value >= FULL_FACT_ROWS ? 0 : 2)}%`
})

const ratioClass = computed(() => (total.value >= FULL_FACT_ROWS ? 'up' : 'down'))

async function load() {
  loading.value = true
  try {
    const r = await factApi.page(page.value, size.value)
    rows.value = r.data.records || []
    total.value = Number(r.data.total) || 0
    pages.value = Number(r.data.pages) || 0
    ms.value = r.ms
  } catch {
    rows.value = []
  } finally {
    loading.value = false
  }
}

function onSizeChange() {
  page.value = 1
  load()
}

onMounted(load)

// 换身份要把页码归 1：changsha 只有 1796 页，如果停在 admin 的第 2000 页会直接空表
watch(
  () => user.userId,
  () => {
    page.value = 1
    load()
  },
)
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.id-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  padding: 14px 18px;
  flex-wrap: wrap;
}

.id-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.avatar {
  width: 40px;
  height: 40px;
  border-radius: 11px;
  display: grid;
  place-items: center;
  font-size: 16px;
  font-weight: 600;
  color: #fff;
  background: linear-gradient(135deg, #3d8bfd, #22d3ee);
  box-shadow: 0 6px 16px rgba(61, 139, 253, 0.32);
}

.id-name {
  font-size: 14px;
  font-weight: 600;
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.id-user {
  font-size: 11px;
  color: var(--ae-muted);
  font-weight: 400;
}

.id-right {
  display: flex;
  align-items: center;
  gap: 28px;
  flex-wrap: wrap;
}

.metric {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.metric .k {
  font-size: 11px;
  color: var(--ae-muted);
}

.metric .v {
  font-size: 18px;
  font-weight: 600;
}

.head-tools {
  display: flex;
  align-items: center;
  gap: 10px;
}

.pager {
  display: flex;
  justify-content: flex-end;
  padding: 12px 18px 0;
}

.foot-note {
  padding: 12px 18px 16px;
  margin: 0;
}

@media (max-width: 900px) {
  .id-right {
    gap: 16px;
  }
}
</style>
