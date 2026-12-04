<template>
  <div class="page">
    <PageHead
      title="区域排行"
      desc="TOP N 排行用窗口函数一次算出名次与占比。topN 上限 100 —— 超了后端直接报错，而不是悄悄截断成 100：静默改参数比报错更难查。"
    >
      <el-button :icon="Download" :loading="exporting" @click="exportXlsx">导出排行</el-button>
      <el-button :icon="Refresh" :loading="loading" @click="load">刷新</el-button>
    </PageHead>

    <div class="panel filter-bar">
      <div class="toolbar">
        <div class="field">
          <label>指标分类</label>
          <el-select v-model="category" style="width: 150px" @change="load">
            <el-option v-for="c in categories" :key="c" :label="c" :value="c" />
          </el-select>
        </div>

        <div class="field">
          <label>周期类型</label>
          <el-radio-group v-model="periodType" @change="onTypeChange">
            <el-radio-button v-for="t in PERIOD_TYPES" :key="t.value" :value="t.value">{{ t.label }}</el-radio-button>
          </el-radio-group>
        </div>

        <div class="field">
          <label>周期</label>
          <el-select
            v-model="periodCodes"
            multiple
            collapse-tags
            collapse-tags-tooltip
            :max-collapse-tags="3"
            style="min-width: 240px"
            @change="load"
          >
            <el-option v-for="p in periods" :key="p.value" :label="p.label" :value="p.value" />
          </el-select>
        </div>

        <div class="field">
          <label>TOP N</label>
          <el-slider v-model="topN" :min="5" :max="50" :step="5" :marks="{ 10: '10', 30: '30', 50: '50' }" style="width: 180px" @change="load" />
        </div>

        <div class="field push">
          <span class="chip mono">{{ ms }} ms</span>
        </div>
      </div>
    </div>

    <div class="kpi-grid">
      <StatCard label="榜单条数" :value="rows.length" unit="条" :ms="ms" icon="List" hint="等于 topN；接口最多返回 100 条" />
      <StatCard
        label="TOP1 占比"
        :value="fmtShare(rows[0]?.share)"
        icon="Trophy"
        :hint="rows[0] ? `${rows[0].regionName} 占全部区域合计的份额` : '暂无数据'"
      />
      <StatCard
        label="上榜门槛"
        :value="fmtCompact(rows[rows.length - 1]?.totalValue)"
        icon="Bottom"
        :hint="`第 ${rows.length} 名的总值，低于它的区域没进榜`"
      />
      <StatCard
        label="榜单合计"
        :value="fmtCompact(sumValue)"
        icon="Sum"
        hint="TOP N 的总值之和，不含未上榜区域"
      />
    </div>

    <div class="chart-grid">
      <div class="panel">
        <div class="panel-head">
          <span class="panel-title">TOP {{ rows.length }} 横向排行</span>
          <span class="chip">{{ category }}</span>
        </div>
        <div class="panel-body">
          <BaseChart :option="barOption" :loading="loading" :empty="!loading && rows.length === 0" :height="chartHeight" />
        </div>
      </div>

      <div class="panel">
        <div class="panel-head">
          <span class="panel-title">名次明细</span>
          <span class="hint">占比 = 该区域 / 全部可见区域合计</span>
        </div>
        <el-table :data="rows" height="520" stripe>
          <el-table-column label="#" width="60" align="center">
            <template #default="{ row }">
              <span class="rank-badge" :class="`r${Math.min(row.rankNo, 4)}`">{{ row.rankNo }}</span>
            </template>
          </el-table-column>
          <el-table-column prop="regionName" label="区域" min-width="130" show-overflow-tooltip />
          <el-table-column label="总值" align="right" min-width="130">
            <template #default="{ row }">
              <span class="num-cell">{{ fmtNumber(row.totalValue) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="占比" width="130">
            <template #default="{ row }">
              <div class="share">
                <div class="share-bar">
                  <i :style="{ width: shareWidth(row.share) }"></i>
                </div>
                <span class="mono">{{ fmtShare(row.share) }}</span>
              </div>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import type { EChartsOption } from 'echarts'
import { ElMessage } from 'element-plus'
import { Download, Refresh } from '@element-plus/icons-vue'
import PageHead from '@/components/PageHead.vue'
import StatCard from '@/components/StatCard.vue'
import BaseChart from '@/components/BaseChart.vue'
import { statApi } from '@/api/stat'
import { metaApi } from '@/api/meta'
import { exportApi } from '@/api/files'
import { useUserStore } from '@/stores/user'
import type { RegionRank } from '@/api/types'
import { C, categoryAxis, hexA, tooltip, valueAxis } from '@/utils/chart'
import { fmtBytes, fmtCompact, fmtMs, fmtNumber, fmtShare, toNum } from '@/utils/format'
import { PERIOD_TYPES, defaultPeriods, periodOptions, type PeriodType } from '@/utils/period'

const user = useUserStore()

const categories = ref<string[]>([])
const category = ref('')
const periodType = ref<PeriodType>('Y')
const periodCodes = ref<string[]>(defaultPeriods('Y'))
const topN = ref(10)
const rows = ref<RegionRank[]>([])
const loading = ref(false)
const exporting = ref(false)
const ms = ref(0)

const periods = computed(() => periodOptions(periodType.value))

const sumValue = computed(() => rows.value.reduce((s, r) => s + (toNum(r.totalValue) ?? 0), 0))
const maxShare = computed(() => Math.max(...rows.value.map((r) => r.share ?? 0), 0.0001))

/** 表格里的占比条：按"最大值归一"而不是按 100%，否则 1% 的条几乎看不见 */
function shareWidth(share: number | null): string {
  const ratio = (share ?? 0) / maxShare.value
  return `${Math.max(ratio * 100, 2)}%`
}

/** 表格行多的时候图也跟着变高，避免柱子被挤成一条线 */
const chartHeight = computed(() => `${Math.max(320, rows.value.length * 30 + 60)}px`)

function onTypeChange(t: PeriodType) {
  periodCodes.value = defaultPeriods(t)
  load()
}

async function load() {
  if (!category.value) return
  loading.value = true
  try {
    const r = await statApi.topRegions(
      { category: category.value, periodType: periodType.value, periodCodes: periodCodes.value },
      topN.value,
    )
    rows.value = r.data || []
    ms.value = r.ms
  } catch {
    rows.value = []
  } finally {
    loading.value = false
  }
}

async function exportXlsx() {
  if (!category.value) return
  exporting.value = true
  try {
    const r = await exportApi.stat({
      kind: 'top',
      category: category.value,
      periodType: periodType.value,
      periodCodes: [...periodCodes.value].sort().join(','),
      topN: topN.value,
    })
    ElMessage.success(`已下载 ${r.fileName}（${fmtBytes(r.bytes)}，耗时 ${fmtMs(r.ms)}）`)
  } catch {
    /* 已提示 */
  } finally {
    exporting.value = false
  }
}

onMounted(async () => {
  try {
    categories.value = await metaApi.indicatorCategories()
    category.value = categories.value[0] || ''
    if (category.value) await load()
  } catch {
    /* 空态 */
  }
})

watch(() => user.userId, load)

const barOption = computed<EChartsOption>(() => {
  // 横向柱状图的 Y 轴是从下往上画的，所以要反过来，#1 才会在最上面
  const data = [...rows.value].reverse()

  return {
    grid: { left: 10, right: 70, top: 16, bottom: 10, containLabel: true },
    tooltip: {
      ...tooltip(),
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      valueFormatter: (v) => fmtNumber(v as number),
    },
    xAxis: valueAxis(),
    yAxis: categoryAxis({
      data: data.map((r) => r.regionName),
      axisLabel: { color: C.muted, fontSize: 11, width: 110, overflow: 'truncate' },
    }),
    series: [
      {
        type: 'bar',
        barMaxWidth: 16,
        data: data.map((r, i) => ({
          value: toNum(r.totalValue) ?? 0,
          itemStyle: {
            borderRadius: [0, 4, 4, 0],
            color: {
              type: 'linear',
              x: 0,
              y: 0,
              x2: 1,
              y2: 0,
              colorStops: [
                { offset: 0, color: hexA(C.brand, 0.35) },
                { offset: 1, color: data.length - 1 - i < 3 ? C.cyan : C.brand },
              ],
            },
          },
        })),
        label: {
          show: true,
          position: 'right',
          color: C.muted,
          fontSize: 11,
          formatter: (p: any) => fmtCompact(p.value),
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

.filter-bar {
  padding: 12px 16px;
}

.field.push {
  margin-left: auto;
}

.kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}

.chart-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 14px;
  align-items: start;
}

.rank-badge {
  display: inline-grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 6px;
  font-size: 11px;
  font-family: 'JetBrains Mono', Consolas, monospace;
  background: rgba(139, 160, 189, 0.14);
  color: var(--ae-text-2);
}

.rank-badge.r1 {
  background: linear-gradient(135deg, #f0b429, #d97706);
  color: #1b1204;
  font-weight: 700;
}

.rank-badge.r2 {
  background: linear-gradient(135deg, #cbd5e1, #94a3b8);
  color: #101828;
  font-weight: 700;
}

.rank-badge.r3 {
  background: linear-gradient(135deg, #d97757, #b45309);
  color: #fff;
  font-weight: 700;
}

.share {
  display: flex;
  align-items: center;
  gap: 8px;
}

.share-bar {
  flex: 1;
  height: 6px;
  border-radius: 4px;
  background: rgba(139, 160, 189, 0.16);
  overflow: hidden;
}

.share-bar i {
  display: block;
  height: 100%;
  border-radius: 4px;
  background: linear-gradient(90deg, #3d8bfd, #22d3ee);
}

@media (max-width: 1360px) {
  .kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 1100px) {
  .chart-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
