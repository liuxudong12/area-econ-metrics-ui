<template>
  <div class="page">
    <PageHead
      title="趋势分析"
      desc="按周期看走势。这个接口加联合索引 idx_tpi 后从 133 ms 降到 9.7 ms，扫描行数 48.9 万 → 5,418 —— 你现在看到的就是索引生效后的版本。"
    >
      <el-button :icon="Download" :loading="exporting" @click="exportXlsx">导出本期数据</el-button>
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
          <label>周期（可多选）</label>
          <el-select
            v-model="periodCodes"
            multiple
            collapse-tags
            collapse-tags-tooltip
            :max-collapse-tags="4"
            filterable
            style="min-width: 300px"
            @change="load"
          >
            <el-option v-for="p in periods" :key="p.value" :label="p.label" :value="p.value" />
          </el-select>
        </div>

        <div class="field push">
          <span class="chip mono">{{ ms }} ms</span>
          <span class="chip">{{ rows.length }} 个周期</span>
        </div>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head">
        <span class="panel-title">{{ category }} · 周期总值走势</span>
        <span class="hint">纵轴按数据范围缩放（不从 0 开始），看相对变化；绝对值以下表为准</span>
      </div>
      <div class="panel-body">
        <BaseChart :option="lineOption" :loading="loading" :empty="!loading && rows.length === 0" height="360px" />
      </div>
    </div>

    <div class="panel">
      <div class="panel-head">
        <span class="panel-title">逐周期明细</span>
        <span class="hint">环比由前端根据本页数据算，不额外发请求</span>
      </div>
      <el-table :data="rows" size="default" height="360" stripe>
        <el-table-column prop="periodCode" label="周期" width="140">
          <template #default="{ row }">
            <span class="mono">{{ row.periodCode }}</span>
          </template>
        </el-table-column>
        <el-table-column label="总值" align="right" min-width="180">
          <template #default="{ row }">
            <span class="num-cell">{{ fmtNumber(row.value) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="环比增量" align="right" min-width="160">
          <template #default="{ row }">
            <span class="num-cell" :class="growthClass(row.delta)">
              {{ row.delta === null ? '--' : fmtNumber(row.delta) }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="环比" align="right" width="140">
          <template #default="{ row }">
            <span class="num-cell" :class="growthClass(row.rate)">{{ fmtRate(row.rate) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="说明" min-width="180">
          <template #default="{ row }">
            <span class="hint">{{ row.note }}</span>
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
import BaseChart from '@/components/BaseChart.vue'
import { statApi } from '@/api/stat'
import { metaApi } from '@/api/meta'
import { exportApi } from '@/api/files'
import { useUserStore } from '@/stores/user'
import type { PeriodMetricStat } from '@/api/types'
import { C, categoryAxis, tooltip, valueAxis } from '@/utils/chart'
import { fmtBytes, fmtMs, fmtNumber, fmtRate, growthClass, toNum } from '@/utils/format'
import { PERIOD_TYPES, defaultPeriods, periodOptions, prevPeriod, type PeriodType } from '@/utils/period'

const user = useUserStore()

const categories = ref<string[]>([])
const category = ref('')
const periodType = ref<PeriodType>('Y')
const periodCodes = ref<string[]>(defaultPeriods('Y'))
const series = ref<PeriodMetricStat[]>([])
const loading = ref(false)
const exporting = ref(false)
const ms = ref(0)

const periods = computed(() => periodOptions(periodType.value))

interface Row {
  periodCode: string
  value: number
  delta: number | null
  rate: number | null
  note: string
}

/**
 * 环比 = (本期 - 上期) / 上期。
 *
 * 注意"上期"不是"数组里的前一行"，而是"编码意义上的上一个周期"：
 * 如果用户只选了 2022 和 2024（跳过了 2023），2024 的上期是 2023 —— 数据库里没有，
 * 那就该显示 "--"，而不是拿 2022 的值硬算出一个假的 +80%。
 */
const rows = computed<Row[]>(() => {
  const map = new Map<string, number>()
  for (const s of series.value) {
    map.set(s.periodCode, toNum(s.totalValue) ?? 0)
  }

  return [...series.value]
    .sort((a, b) => a.periodCode.localeCompare(b.periodCode))
    .map((s) => {
      const value = toNum(s.totalValue) ?? 0
      const prevCode = prevPeriod(s.periodCode, periodType.value)
      const prev = prevCode ? map.get(prevCode) : undefined

      if (prev === undefined) {
        return {
          periodCode: s.periodCode,
          value,
          delta: null,
          rate: null,
          note: '上一周期未在本次查询范围内',
        }
      }
      if (prev === 0) {
        return { periodCode: s.periodCode, value, delta: value, rate: null, note: '上期为 0，增长率无意义' }
      }
      return {
        periodCode: s.periodCode,
        value,
        delta: value - prev,
        rate: ((value - prev) / Math.abs(prev)) * 100,
        note: `对比 ${prevCode}`,
      }
    })
})

function onTypeChange(t: PeriodType) {
  periodCodes.value = defaultPeriods(t)
  load()
}

async function load() {
  if (!category.value || !periodCodes.value.length) return
  loading.value = true
  try {
    const r = await statApi.trend({
      category: category.value,
      periodType: periodType.value,
      periodCodes: periodCodes.value,
    })
    series.value = r.data || []
    ms.value = r.ms
  } catch {
    series.value = []
  } finally {
    loading.value = false
  }
}

async function exportXlsx() {
  if (!category.value) return
  exporting.value = true
  try {
    const r = await exportApi.stat({
      kind: 'trend',
      category: category.value,
      periodType: periodType.value,
      periodCodes: [...periodCodes.value].sort().join(','),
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

const lineOption = computed<EChartsOption>(() => {
  const data = rows.value
  const maxIdx = data.reduce((best, r, i) => (r.value > (data[best]?.value ?? -Infinity) ? i : best), 0)

  return {
    grid: { left: 10, right: 26, top: 34, bottom: 10, containLabel: true },
    tooltip: {
      ...tooltip(),
      trigger: 'axis',
      valueFormatter: (v) => fmtNumber(v as number),
    },
    xAxis: categoryAxis({ data: data.map((r) => r.periodCode), boundaryGap: false }),
    // scale: true → 纵轴不强制从 0 开始。三年总值从 221 万到 225 万，
    // 从 0 起画就是一条贴顶的直线，看不出任何趋势。这里用折线不用面积填充，
    // 避免"非零基线 + 面积"造成的视觉夸大。
    yAxis: valueAxis({ scale: true }),
    series: [
      {
        type: 'line',
        smooth: true,
        symbol: 'circle',
        symbolSize: 7,
        data: data.map((r) => r.value),
        lineStyle: { width: 2.5, color: C.brand },
        itemStyle: { color: C.cyan, borderColor: '#0f1727', borderWidth: 2 },
        markPoint:
          data.length > 1
            ? {
                symbol: 'pin',
                symbolSize: 44,
                itemStyle: { color: C.amber },
                label: { color: '#101828', fontSize: 10, formatter: '峰值' },
                data: [{ name: '峰值', coord: [maxIdx, data[maxIdx]?.value ?? 0], value: data[maxIdx]?.value ?? 0 }],
              }
            : undefined,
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
</style>
