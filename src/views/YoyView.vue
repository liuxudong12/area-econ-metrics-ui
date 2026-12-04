<template>
  <div class="page">
    <PageHead
      title="同比 / 环比"
      desc="同一个接口，传年周期算同比，传月周期就算环比。基期和当期不能相同 —— 后端会直接拒掉，因为那样增长率恒为 0，返回一个「看起来正常」的假结果比报错更糟。"
    >
      <el-button :icon="Download" :loading="exporting" @click="exportXlsx">导出对比结果</el-button>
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
          <label>基期</label>
          <el-select v-model="basePeriod" filterable style="width: 150px" @change="load">
            <el-option v-for="p in periods" :key="p.value" :label="p.label" :value="p.value" />
          </el-select>
        </div>

        <div class="field">
          <label>当期</label>
          <el-select v-model="currentPeriod" filterable style="width: 150px" @change="load">
            <el-option v-for="p in periods" :key="p.value" :label="p.label" :value="p.value" />
          </el-select>
        </div>

        <div class="field push">
          <span class="chip mono">{{ ms }} ms</span>
          <span class="chip">{{ rows.length }} 个区域</span>
        </div>
      </div>
    </div>

    <div class="kpi-grid">
      <StatCard label="上涨区域" :value="upCount" unit="个" icon="Top" :hint="`增长率 > 0 的区域数，占比 ${pct(upCount)}`" />
      <StatCard label="下降区域" :value="downCount" unit="个" icon="Bottom" :hint="`增长率 < 0 的区域数，占比 ${pct(downCount)}`" />
      <StatCard
        label="无基期数据"
        :value="noBaseCount"
        unit="个"
        icon="QuestionFilled"
        hint="基期没有记录，增长率为 null → 页面显示 --，不显示 0%"
      />
      <StatCard
        label="最高增长"
        :value="topGrower ? fmtRate(topGrower.growthRate) : '--'"
        :hint="topGrower ? `${topGrower.regionName}：${fmtNumber(topGrower.baseValue)} → ${fmtNumber(topGrower.currentValue)}` : '暂无数据'"
      />
    </div>

    <div class="panel">
      <div class="panel-head">
        <span class="panel-title">增长率分布（{{ basePeriod }} → {{ currentPeriod }}）</span>
        <span class="hint">按增长率降序，最多画 16 个区域</span>
      </div>
      <div class="panel-body">
        <BaseChart :option="barOption" :loading="loading" :empty="!loading && rows.length === 0" height="330px" />
      </div>
    </div>

    <div class="panel">
      <div class="panel-head">
        <span class="panel-title">逐区域对比</span>
        <span class="hint">红涨绿跌（国内习惯）；排序把 null 放在最后</span>
      </div>
      <el-table :data="sortedRows" height="420" stripe>
        <el-table-column prop="regionCode" label="区域编码" width="120">
          <template #default="{ row }"><span class="mono">{{ row.regionCode }}</span></template>
        </el-table-column>
        <el-table-column prop="regionName" label="区域" min-width="140" show-overflow-tooltip />
        <el-table-column label="基期值" align="right" min-width="150">
          <template #default="{ row }"><span class="num-cell">{{ fmtNumber(row.baseValue) }}</span></template>
        </el-table-column>
        <el-table-column label="当期值" align="right" min-width="150">
          <template #default="{ row }"><span class="num-cell">{{ fmtNumber(row.currentValue) }}</span></template>
        </el-table-column>
        <el-table-column label="增量" align="right" min-width="140">
          <template #default="{ row }">
            <span class="num-cell" :class="growthClass(toNum(row.growth))">
              {{ row.growth === null ? '--' : fmtNumber(row.growth) }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="增长率" align="right" width="130">
          <template #default="{ row }">
            <span class="num-cell" :class="growthClass(row.growthRate)">
              <el-icon v-if="row.growthRate !== null" :size="12" style="vertical-align: -2px">
                <component :is="row.growthRate > 0 ? 'CaretTop' : row.growthRate < 0 ? 'CaretBottom' : 'Minus'" />
              </el-icon>
              {{ fmtRate(row.growthRate) }}
            </span>
          </template>
        </el-table-column>
      </el-table>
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
import type { RegionYoy } from '@/api/types'
import { C, categoryAxis, tooltip, valueAxis } from '@/utils/chart'
import { fmtBytes, fmtMs, fmtNumber, fmtRate, growthClass, toNum } from '@/utils/format'
import { PERIOD_TYPES, periodOptions, type PeriodType } from '@/utils/period'

const user = useUserStore()

const categories = ref<string[]>([])
const category = ref('')
const periodType = ref<PeriodType>('Y')
const basePeriod = ref('2024')
const currentPeriod = ref('2025')
const rows = ref<RegionYoy[]>([])
const loading = ref(false)
const exporting = ref(false)
const ms = ref(0)

const periods = computed(() => periodOptions(periodType.value))

const sortedRows = computed(() =>
  [...rows.value].sort((a, b) => {
    const x = a.growthRate
    const y = b.growthRate
    if (x === null && y === null) return 0
    if (x === null) return 1
    if (y === null) return -1
    return y - x
  }),
)

const upCount = computed(() => rows.value.filter((r) => (r.growthRate ?? 0) > 0).length)
const downCount = computed(() => rows.value.filter((r) => (r.growthRate ?? 0) < 0).length)
const noBaseCount = computed(() => rows.value.filter((r) => r.growthRate === null).length)
const topGrower = computed(() => {
  const list = rows.value.filter((r) => r.growthRate !== null && Number.isFinite(r.growthRate))
  if (!list.length) return null
  return list.reduce((best, r) => ((r.growthRate as number) > (best.growthRate as number) ? r : best))
})

function pct(n: number): string {
  if (!rows.value.length) return '--'
  return `${((n / rows.value.length) * 100).toFixed(1)}%`
}

function defaults(t: PeriodType): [string, string] {
  if (t === 'Y') return ['2024', '2025']
  if (t === 'Q') return ['2025Q4', '2026Q1']
  return ['2026-02', '2026-03']
}

function onTypeChange(t: PeriodType) {
  const [b, c] = defaults(t)
  basePeriod.value = b
  currentPeriod.value = c
  load()
}

async function load() {
  if (!category.value) return
  if (basePeriod.value === currentPeriod.value) {
    ElMessage.warning('基期和当期不能相同，否则增长率恒为 0')
    return
  }
  loading.value = true
  try {
    const r = await statApi.yoy(category.value, periodType.value, basePeriod.value, currentPeriod.value)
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
  if (basePeriod.value === currentPeriod.value) {
    ElMessage.warning('基期和当期不能相同')
    return
  }
  exporting.value = true
  try {
    const r = await exportApi.stat({
      kind: 'yoy',
      category: category.value,
      periodType: periodType.value,
      basePeriod: basePeriod.value,
      currentPeriod: currentPeriod.value,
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
  const ranked = sortedRows.value.filter((r) => r.growthRate !== null && Number.isFinite(r.growthRate))

  /**
   * 只取"增长最快的 8 个 + 下滑最多的 6 个"，而不是简单取前 16。
   * 原因：数据里绝大多数区域都是正增长，按降序截前 16 会得到 16 根全红的柱子 ——
   * 红涨绿跌的配色就白做了，看图的人也看不出"还有一半在跌"。
   */
  const head = ranked.slice(0, 8)
  const tail = ranked.length > 8 ? ranked.slice(-6) : []
  const picked = [...head, ...tail.filter((r) => !head.some((h) => h.regionCode === r.regionCode))]
  const data = picked

  return {
    grid: { left: 10, right: 20, top: 26, bottom: 10, containLabel: true },
    tooltip: {
      ...tooltip(),
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: any) => {
        const p = params[0]
        return `${p.name}<br/>增长率 ${Number(p.value).toFixed(2)}%`
      },
    },
    xAxis: categoryAxis({
      data: data.map((r) => r.regionName),
      axisLabel: { color: C.muted, fontSize: 10, interval: 0, rotate: 34 },
    }),
    yAxis: valueAxis({ axisLabel: { color: C.muted, fontSize: 11, formatter: (v: number) => `${v}%` } }),
    series: [
      {
        type: 'bar',
        barMaxWidth: 22,
        data: data.map((r) => {
          const v = r.growthRate as number
          return {
            value: v,
            itemStyle: {
              color: v >= 0 ? C.up : C.down,
              borderRadius: v >= 0 ? [4, 4, 0, 0] : [0, 0, 4, 4],
              opacity: 0.92,
            },
          }
        }),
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
  gap: 8px;
}

.kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}

@media (max-width: 1360px) {
  .kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
