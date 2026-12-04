<template>
  <div class="page">
    <PageHead title="概览大屏" desc="把 category-summary / top-regions / yoy 三个接口拼成一块屏。每块面板右上角的毫秒数都是本次请求的真实耗时，不是写死的文案。">
      <el-button :icon="Refresh" :loading="loading" @click="load">刷新</el-button>
    </PageHead>

    <!-- 筛选条 -->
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
            <el-radio-button v-for="t in PERIOD_TYPES" :key="t.value" :value="t.value">
              {{ t.label }}
            </el-radio-button>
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

        <div class="field push">
          <el-tag v-if="user.me" size="small" effect="plain" type="info">
            当前身份：{{ user.me.displayName }} · {{ user.scopeLabel }}
          </el-tag>
        </div>
      </div>
    </div>

    <!-- KPI -->
    <div class="kpi-grid">
      <StatCard
        label="可见区域"
        :value="regionCount"
        unit="个"
        :ms="ms.summary"
        icon="Location"
        hint="当前身份下 category-summary 返回的行数。换用户会立刻变。"
      />
      <StatCard
        label="汇总总值"
        :value="fmtCompact(totalValue)"
        :ms="ms.summary"
        icon="Money"
        hint="所选分类、所选周期的加总。不做单位换算，口径同底层指标。"
      />
      <StatCard
        label="平均同比"
        :value="fmtRate(avgGrowth)"
        :ms="ms.yoy"
        icon="TopRight"
        hint="各区域增长率的算术平均；基期无数据的区域不计入。"
      />
      <StatCard
        label="首位区域"
        :value="top1?.regionName || '--'"
        small-value
        :ms="ms.top"
        icon="Trophy"
        :hint="top1 ? `总值 ${fmtNumber(top1.totalValue)}，占全部区域合计的 ${fmtShare(top1.share)}` : '暂无数据'"
      />
    </div>

    <!-- 图表 -->
    <div class="chart-grid">
      <div class="panel">
        <div class="panel-head">
          <span class="panel-title">区域总值 TOP 15</span>
          <span class="chip mono">{{ ms.summary }} ms</span>
        </div>
        <div class="panel-body">
          <BaseChart :option="barOption" :loading="loading" :empty="!loading && summary.length === 0" height="330px" />
        </div>
      </div>

      <div class="panel">
        <div class="panel-head">
          <span class="panel-title">前 15 名累计占比</span>
          <span class="chip mono">{{ ms.summary }} ms</span>
        </div>
        <div class="panel-body">
          <BaseChart :option="donutOption" :loading="loading" :empty="!loading && summary.length === 0" height="330px" />
        </div>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head">
        <span class="panel-title">区域同比（增速两端）</span>
        <div class="head-tools">
          <span class="chip">{{ yoyLabel }}</span>
          <span class="chip mono">{{ ms.yoy }} ms</span>
        </div>
      </div>
      <div class="panel-body">
        <BaseChart
          :option="yoyOption"
          :loading="loading"
          :empty="!loading && yoyRows.length === 0"
          height="300px"
          empty-text="需要至少 2 个周期才能算同比"
          empty-hint="把上面的周期多选几个，或选一个更早的周期作为基期"
        />
        <p class="hint note">
          红色 = 同比增长，绿色 = 同比下降（国内习惯）。基期没有数据的区域不画柱，表格里显示 "--" ——
          把"没有数据"画成 0% 是最常见的误导。
        </p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import type { EChartsOption } from 'echarts'
import { ElMessage } from 'element-plus'
import { Refresh } from '@element-plus/icons-vue'
import PageHead from '@/components/PageHead.vue'
import StatCard from '@/components/StatCard.vue'
import BaseChart from '@/components/BaseChart.vue'
import { statApi } from '@/api/stat'
import { metaApi } from '@/api/meta'
import { useUserStore } from '@/stores/user'
import type { RegionMetricStat, RegionRank, RegionYoy } from '@/api/types'
import { C, categoryAxis, gradient, tooltip, valueAxis } from '@/utils/chart'
import { fmtCompact, fmtNumber, fmtRate, fmtShare, toNum } from '@/utils/format'
import { PERIOD_TYPES, defaultPeriods, periodOptions, prevPeriod, type PeriodType } from '@/utils/period'

const user = useUserStore()

const categories = ref<string[]>([])
const category = ref('')
const periodType = ref<PeriodType>('Y')
const periodCodes = ref<string[]>(defaultPeriods('Y'))

const summary = ref<RegionMetricStat[]>([])
const ranks = ref<RegionRank[]>([])
const yoyRows = ref<RegionYoy[]>([])
const loading = ref(false)
const ms = ref({ summary: 0, top: 0, yoy: 0 })

const periods = computed(() => periodOptions(periodType.value))

const sortedSummary = computed(() =>
  [...summary.value]
    .map((r) => ({ ...r, v: toNum(r.totalValue) ?? 0 }))
    .sort((a, b) => b.v - a.v),
)

const regionCount = computed(() => summary.value.length)
const totalValue = computed(() => sortedSummary.value.reduce((s, r) => s + r.v, 0))
const top1 = computed(() => ranks.value[0] || null)

const avgGrowth = computed(() => {
  const vals = yoyRows.value
    .map((r) => r.growthRate)
    .filter((v): v is number => v !== null && Number.isFinite(v))
  if (!vals.length) return null
  return vals.reduce((s, v) => s + v, 0) / vals.length
})

const yoyLabel = computed(() => {
  const codes = [...periodCodes.value].sort()
  if (codes.length >= 2) return `${codes[codes.length - 2]} → ${codes[codes.length - 1]}`
  if (codes.length === 1) {
    const prev = prevPeriod(codes[0], periodType.value)
    return prev ? `${prev} → ${codes[0]}` : '周期不足'
  }
  return '周期不足'
})

/** 周期类型一变，周期编码格式就完全变了（2024 / 2024Q1 / 2024-01），必须重置 */
function onTypeChange(t: PeriodType) {
  periodCodes.value = defaultPeriods(t)
  load()
}

async function loadYoy() {
  const codes = [...periodCodes.value].sort()
  let base = ''
  let current = ''
  if (codes.length >= 2) {
    base = codes[codes.length - 2]
    current = codes[codes.length - 1]
  } else if (codes.length === 1) {
    base = prevPeriod(codes[0], periodType.value) || ''
    current = codes[0]
  }

  if (!base || !current) {
    yoyRows.value = []
    ms.value.yoy = 0
    return
  }

  const r = await statApi.yoy(category.value, periodType.value, base, current)
  yoyRows.value = r.data || []
  ms.value.yoy = r.ms
}

async function load() {
  if (!category.value || !periodCodes.value.length) return
  loading.value = true
  try {
    const q = { category: category.value, periodType: periodType.value, periodCodes: periodCodes.value }
    const [s, t] = await Promise.all([statApi.categorySummary(q), statApi.topRegions(q, 10)])
    summary.value = s.data || []
    ranks.value = t.data || []
    ms.value.summary = s.ms
    ms.value.top = t.ms
    await loadYoy()
  } catch {
    summary.value = []
    ranks.value = []
    yoyRows.value = []
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  try {
    categories.value = await metaApi.indicatorCategories()
    category.value = categories.value[0] || ''
    if (!category.value) {
      ElMessage.warning('指标字典为空，请先执行 sql/schema.sql 与指标数据脚本')
      return
    }
    await load()
  } catch {
    /* 后端未启动时保持空态，不白屏 */
  }
})

// 在别的页面换了身份，回到这页也要跟着变
watch(() => user.userId, load)

const barOption = computed<EChartsOption>(() => {
  const top = sortedSummary.value.slice(0, 15)
  return {
    grid: { left: 10, right: 18, top: 26, bottom: 10, containLabel: true },
    tooltip: {
      ...tooltip(),
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      valueFormatter: (v) => fmtNumber(v as number),
    },
    xAxis: categoryAxis({
      data: top.map((d) => d.regionName),
      axisLabel: { color: C.muted, fontSize: 10, interval: 0, rotate: 34 },
    }),
    yAxis: valueAxis(),
    series: [
      {
        type: 'bar',
        barMaxWidth: 22,
        data: top.map((d) => d.v),
        itemStyle: { borderRadius: [4, 4, 0, 0], color: gradient(C.brand, 0.9, 0.15) },
        emphasis: { itemStyle: { color: C.cyan } },
      },
    ],
  }
})

const donutOption = computed<EChartsOption>(() => {
  /**
   * 为什么这里不是环形图，而是"累计占比"折线？
   *
   * 试过 TOP5 环形图，两个问题：
   *   ① 只画 TOP5，ECharts 的百分比是"相对 TOP5 合计"算的，图上写 21%，
   *      实际占全部 150 个区域只有 1% —— 标签会骗人；
   *   ② 补上"其他 145 个区域"后，其他占 95%，五个小片细得看不见。
   *
   * 换成累计占比曲线：前 N 名加起来占全量多少，一眼能看出集中度。
   * 150 个区域如果比较均匀，这条线会很缓 —— 这本身就是个结论。
   */
  const list = sortedSummary.value.slice(0, 15)
  let acc = 0
  const cum = list.map((r) => {
    acc += r.v
    return Number(((acc / (totalValue.value || 1)) * 100).toFixed(2))
  })

  return {
    tooltip: {
      ...tooltip(),
      trigger: 'axis',
      formatter: (params: any) => {
        const p = params[0]
        const row = list[p.dataIndex]
        return `${p.name}<br/>累计占比 ${p.value}%<br/>本期 ${fmtNumber(row?.v ?? 0)}`
      },
    },
    grid: { left: 10, right: 20, top: 24, bottom: 10, containLabel: true },
    xAxis: categoryAxis({
      data: list.map((r) => r.regionName),
      axisLabel: { color: C.muted, fontSize: 10, interval: 0, rotate: 34 },
    }),
    yAxis: valueAxis({
      max: Math.max(20, Math.ceil((cum[cum.length - 1] ?? 10) / 10) * 10),
      axisLabel: { color: C.muted, fontSize: 11, formatter: (v: number) => `${v}%` },
    }),
    series: [
      {
        type: 'line',
        smooth: true,
        symbol: 'circle',
        symbolSize: 5,
        data: cum,
        lineStyle: { width: 2, color: C.cyan },
        itemStyle: { color: C.cyan },
        areaStyle: { color: gradient(C.cyan, 0.35, 0.02) },
      },
    ],
  }
})

const yoyOption = computed<EChartsOption>(() => {
  const ranked = yoyRows.value
    .filter((r) => r.growthRate !== null && Number.isFinite(r.growthRate))
    .sort((a, b) => (b.growthRate as number) - (a.growthRate as number))

  // 两端各取一半：只取前 N 名会得到清一色的红柱，看不出还有区域在跌
  const head = ranked.slice(0, 7)
  const tail = ranked.length > 7 ? ranked.slice(-7) : []
  const rows = [...head, ...tail.filter((r) => !head.some((h) => h.regionCode === r.regionCode))]

  return {
    grid: { left: 10, right: 18, top: 26, bottom: 10, containLabel: true },
    tooltip: {
      ...tooltip(),
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      valueFormatter: (v) => `${Number(v).toFixed(2)}%`,
    },
    xAxis: categoryAxis({
      data: rows.map((r) => r.regionName),
      axisLabel: { color: C.muted, fontSize: 10, interval: 0, rotate: 34 },
    }),
    yAxis: valueAxis({ axisLabel: { color: C.muted, fontSize: 11, formatter: (v: number) => `${v}%` } }),
    series: [
      {
        type: 'bar',
        barMaxWidth: 20,
        data: rows.map((r) => {
          const v = r.growthRate as number
          return {
            value: v,
            itemStyle: {
              color: v >= 0 ? C.up : C.down,
              borderRadius: v >= 0 ? [4, 4, 0, 0] : [0, 0, 4, 4],
              opacity: 0.9,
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
}

.kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}

.chart-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.75fr) minmax(0, 1fr);
  gap: 14px;
}

.note {
  margin: 10px 0 0;
}

.head-tools {
  display: flex;
  align-items: center;
  gap: 8px;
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
