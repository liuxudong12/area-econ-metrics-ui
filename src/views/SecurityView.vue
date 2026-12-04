<template>
  <div class="page">
    <PageHead
      title="权限对比"
      desc="同一接口、同样参数、四种身份切着发请求。数字必须不一样 —— 如果四种身份返回的结果相同，那「行级数据权限」就只是 README 里的一个词。"
    >
      <el-button type="primary" :icon="VideoPlay" :loading="comparing" @click="runCompare">重新运行对比</el-button>
    </PageHead>

    <!-- 身份卡 -->
    <div class="users">
      <div
        v-for="u in user.users"
        :key="u.id"
        class="user-card panel"
        :class="{ active: u.id === user.userId }"
      >
        <div class="uc-top">
          <div class="avatar">{{ u.displayName.slice(0, 1) }}</div>
          <el-tag v-if="u.id === user.userId" size="small" type="primary" effect="dark">当前</el-tag>
        </div>
        <div class="uc-name">{{ u.displayName }}</div>
        <div class="uc-user mono">@{{ u.username }}</div>
        <div class="uc-scope">
          <span class="mono">{{ u.dataScope }}</span>
          <span v-if="u.regionCode" class="mono">/ {{ u.regionCode }}</span>
          <span v-else class="muted">/ 无辖区</span>
        </div>
        <el-button size="small" :type="u.id === user.userId ? 'info' : 'primary'" plain @click="switchTo(u.id)">
          {{ u.id === user.userId ? '正在使用' : '切换为该身份' }}
        </el-button>
      </div>
    </div>

    <!-- 对比结果 -->
    <div class="panel">
      <div class="panel-head">
        <span class="panel-title">对比实验结果</span>
        <span class="hint">口径：{{ category }} · 年 · 2024,2025,2026</span>
      </div>

      <el-table :data="rows" v-loading="comparing" stripe>
        <el-table-column label="身份" min-width="170">
          <template #default="{ row }">
            <div class="who">
              <span class="who-name">{{ row.user.displayName }}</span>
              <span class="mono hint">{{ row.user.username }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="数据范围" width="160">
          <template #default="{ row }">
            <span class="mono">{{ row.user.dataScope }}</span>
            <span class="mono muted">{{ row.user.regionCode ? ` / ${row.user.regionCode}` : ' / —' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="可见区域数" align="right" width="130">
          <template #default="{ row }">
            <span class="num-cell big" :class="row.regions === 0 ? 'dim' : ''">
              {{ row.error ? '错误' : fmtNumber(row.regions, 0) }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="明细 total" align="right" width="160">
          <template #default="{ row }">
            <span class="num-cell big" :class="row.factTotal === 0 ? 'dim' : ''">
              {{ row.error ? '错误' : fmtNumber(row.factTotal, 0) }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="全表占比" width="120" align="right">
          <template #default="{ row }">
            <span class="mono">{{ row.factTotal ? ((row.factTotal / FULL) * 100).toFixed(2) + '%' : '0%' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="两个请求合计" width="130" align="right">
          <template #default="{ row }">
            <span class="mono hint">{{ row.ms === null ? '--' : row.ms + ' ms' }}</span>
          </template>
        </el-table-column>
      </el-table>

      <div class="chart-2">
        <div>
          <div class="sub-title">可见区域数（category-summary 返回的行数）</div>
          <BaseChart :option="regionOption" :loading="comparing" :empty="!comparing && !rows.length" height="240px" />
        </div>
        <div>
          <div class="sub-title">明细 total（/api/fact/page 的 COUNT 结果）</div>
          <BaseChart :option="factOption" :loading="comparing" :empty="!comparing && !rows.length" height="240px" />
        </div>
      </div>

      <p class="hint tail">
        这两个数字来自完全不同的两套 SQL 路径：左侧是手写聚合 SQL 被拦截器改写 WHERE，
        右侧是 MyBatis-Plus 分页插件在权限之后做 COUNT。两条都对了，才说明权限真的落到了 SQL 层。
        <br />
        最后一个身份（辖区为空）返回 0 是 <b>正确结果</b>，不是故障 —— 页面要能优雅地显示"无可见数据"，
        而不是白屏或报错。
      </p>
    </div>

    <!-- 权限标注清单 -->
    <div class="panel">
      <div class="panel-head">
        <span class="panel-title">权限标注清单</span>
        <span class="hint">/api/auth/data-scope · 每次新增 Mapper 方法都该跑一遍</span>
      </div>
      <div class="panel-body">
        <div class="legend">
          <span class="chip"><i class="dot" style="background: #16c784"></i>PROTECTED 已标 @DataScope</span>
          <span class="chip"><i class="dot" style="background: #f0b429"></i>SUSPECT 看起来是查询却没标，需人工确认</span>
          <span class="chip"><i class="dot" style="background: #8ba0bd"></i>WRITE 写操作（本项目未做归属校验）</span>
        </div>

        <el-table :data="scopes" v-loading="loadingScope" height="330" size="small" stripe>
          <el-table-column prop="mapper" label="Mapper" min-width="200" show-overflow-tooltip />
          <el-table-column prop="method" label="方法" min-width="220" show-overflow-tooltip>
            <template #default="{ row }"><span class="mono">{{ row.method }}</span></template>
          </el-table-column>
          <el-table-column label="判定" width="130">
            <template #default="{ row }">
              <el-tag size="small" effect="plain" :type="verdictType(row.verdict)">{{ row.verdict }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="note" label="备注" min-width="240" show-overflow-tooltip />
        </el-table>
      </div>
    </div>

    <!-- 观测数字 -->
    <div class="obs">
      <div class="panel obs-card">
        <div class="panel-head"><span class="panel-title">SQL 改写开销</span></div>
        <div class="panel-body">
          <div class="obs-text mono">{{ scopeStats || '加载中…' }}</div>
          <p class="hint">
            每个请求都要用 JSqlParser 解析一次 SQL 再插条件。一条统计查询查库 5~20 ms，改写 0.2 ms，
            占比 1%~4% —— 换来的是"数据库只扫该扫的行"，通常净赚十倍以上。
          </p>
        </div>
      </div>

      <div class="panel obs-card">
        <div class="panel-head"><span class="panel-title">缓存命中率</span></div>
        <div class="panel-body">
          <div class="obs-text mono">{{ cacheStats || '加载中…' }}</div>
          <p class="hint">
            命中时 SQL 根本不执行，拦截器也就没机会改写 —— 所以缓存 key 必须带权限指纹
            <span class="mono">R4301</span> / <span class="mono">ALL</span> / <span class="mono">NONE</span>，
            否则 admin 查完的全省数据会躺在缓存里被长沙用户直接拿走。
          </p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { EChartsOption } from 'echarts'
import { ElMessage } from 'element-plus'
import { VideoPlay } from '@element-plus/icons-vue'
import PageHead from '@/components/PageHead.vue'
import BaseChart from '@/components/BaseChart.vue'
import { authApi } from '@/api/auth'
import { metaApi } from '@/api/meta'
import { statApi } from '@/api/stat'
import { getAs } from '@/api/http'
import { useUserStore } from '@/stores/user'
import type { FactRow, Paged, RegionMetricStat, ScopeItem, SysUser } from '@/api/types'
import { C, PALETTE, categoryAxis, gradient, tooltip, valueAxis } from '@/utils/chart'
import { fmtNumber } from '@/utils/format'

const FULL = 489_600

const user = useUserStore()

const rows = ref<
  { user: SysUser; regions: number | null; factTotal: number | null; ms: number | null; error?: string }[]
>([])
const comparing = ref(false)
const scopes = ref<ScopeItem[]>([])
const loadingScope = ref(false)
const scopeStats = ref('')
const cacheStats = ref('')
const category = ref('')

async function switchTo(id: number) {
  await user.switchUser(id)
  ElMessage.success(`已切换为 ${user.me?.displayName}`)
  runCompare()
}

async function runCompare() {
  if (!category.value || !user.users.length) return
  comparing.value = true
  rows.value = []

  try {
    for (const u of user.users) {
      const t0 = performance.now()
      try {
        // 两个请求串行发：先统计、再分页，避免并发把耗时算混
        const summary = await getAs<RegionMetricStat[]>(
          '/api/stat/category-summary',
          { category: category.value, periodType: 'Y', periodCodes: '2024,2025,2026' },
          u.id,
        )
        const page = await getAs<Paged<FactRow>>('/api/fact/page', { page: 1, size: 1 }, u.id)
        rows.value.push({
          user: u,
          regions: summary?.length ?? 0,
          factTotal: Number(page?.total) || 0,
          ms: Math.round(performance.now() - t0),
        })
      } catch {
        rows.value.push({ user: u, regions: null, factTotal: null, ms: null, error: '请求失败' })
      }
    }
  } finally {
    comparing.value = false
  }
}

function verdictType(v: string) {
  if (v === 'PROTECTED') return 'success'
  if (v === 'SUSPECT') return 'warning'
  return 'info'
}

onMounted(async () => {
  try {
    if (!user.users.length) await user.bootstrap()
  } catch {
    /* 后端未启动 */
  }

  try {
    const cats = await metaApi.indicatorCategories()
    category.value = cats[0] || ''
    await runCompare()
  } catch {
    /* 空态 */
  }

  loadingScope.value = true
  try {
    scopes.value = await authApi.dataScope()
  } catch {
    scopes.value = []
  } finally {
    loadingScope.value = false
  }

  authApi.dataScopeStats().then((s) => (scopeStats.value = s)).catch(() => {})
  statApi.cacheStats().then((s) => (cacheStats.value = s)).catch(() => {})
})

const regionOption = computed<EChartsOption>(() => {
  const data = rows.value
  return {
    grid: { left: 10, right: 16, top: 24, bottom: 8, containLabel: true },
    tooltip: { ...tooltip(), trigger: 'axis', valueFormatter: (v) => `${v} 个区域` },
    xAxis: categoryAxis({ data: data.map((r) => r.user.displayName), axisLabel: { color: C.muted, fontSize: 11, interval: 0 } }),
    yAxis: valueAxis(),
    series: [
      {
        type: 'bar',
        barMaxWidth: 34,
        data: data.map((r, i) => ({
          value: r.regions ?? 0,
          itemStyle: { color: gradient(PALETTE[i % PALETTE.length], 0.9, 0.12), borderRadius: [5, 5, 0, 0] },
        })),
        label: { show: true, position: 'top', color: C.text, fontSize: 11 },
      },
    ],
  }
})

const factOption = computed<EChartsOption>(() => {
  const data = rows.value
  return {
    grid: { left: 10, right: 16, top: 24, bottom: 8, containLabel: true },
    tooltip: {
      ...tooltip(),
      trigger: 'axis',
      valueFormatter: (v) => `${Number(v).toLocaleString('zh-CN')} 行`,
    },
    xAxis: categoryAxis({ data: data.map((r) => r.user.displayName), axisLabel: { color: C.muted, fontSize: 11, interval: 0 } }),
    yAxis: valueAxis({ axisLabel: { color: C.muted, fontSize: 11, formatter: (v: number) => `${(v / 10000).toFixed(0)}万` } }),
    series: [
      {
        type: 'bar',
        barMaxWidth: 34,
        data: data.map((r, i) => ({
          value: r.factTotal ?? 0,
          itemStyle: { color: gradient(PALETTE[(i + 1) % PALETTE.length], 0.9, 0.12), borderRadius: [5, 5, 0, 0] },
        })),
        label: {
          show: true,
          position: 'top',
          color: C.text,
          fontSize: 10,
          formatter: (p: any) => Number(p.value).toLocaleString('zh-CN'),
        },
      },
    ],
  }
})
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.users {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
}

.user-card {
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  border-radius: 12px;
  transition: border-color 0.15s, transform 0.15s;
}

.user-card:hover {
  transform: translateY(-2px);
}

.user-card.active {
  border-color: rgba(61, 139, 253, 0.6);
  box-shadow: 0 0 0 1px rgba(61, 139, 253, 0.25), 0 12px 28px rgba(0, 0, 0, 0.3);
}

.uc-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.avatar {
  width: 32px;
  height: 32px;
  border-radius: 9px;
  display: grid;
  place-items: center;
  font-size: 14px;
  font-weight: 600;
  color: #fff;
  background: linear-gradient(135deg, #3d8bfd, #22d3ee);
}

.uc-name {
  font-size: 14px;
  font-weight: 600;
  margin-top: 2px;
}

.uc-user {
  font-size: 11px;
  color: var(--ae-muted);
}

.uc-scope {
  font-size: 11px;
  color: var(--ae-text-2);
  margin-bottom: 4px;
}

.who {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.who-name {
  font-size: 13px;
}

.num-cell.big {
  font-size: 14px;
  font-weight: 600;
}

.num-cell.dim {
  color: var(--ae-muted);
}

.chart-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
  padding: 12px 18px 4px;
}

.sub-title {
  font-size: 12px;
  color: var(--ae-muted);
  margin-bottom: 4px;
}

.legend {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}

.tail {
  padding: 8px 18px 16px;
  margin: 0;
}

.obs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.obs-text {
  font-size: 13px;
  color: var(--ae-text);
  padding: 10px 12px;
  border-radius: 8px;
  background: rgba(10, 16, 28, 0.6);
  border: 1px solid var(--ae-border);
  word-break: break-all;
}

@media (max-width: 1360px) {
  .users {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 1100px) {
  .chart-2,
  .obs {
    grid-template-columns: minmax(0, 1fr);
  }
  .users {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
