<template>
  <div class="chart-wrap" :style="{ height }">
    <div ref="chartEl" class="chart-canvas"></div>

    <!--
      空态是独立的一层，不是"hide 图表"。
      因为这个项目里"没有数据"是一个真实会发生的状态（viewer 辖区为空 → 后端返回 []），
      如果只显示一张空白坐标系，用户会以为是加载失败。
    -->
    <div v-if="!loading && empty" class="empty-mask">
      <el-icon :size="28"><DataLine /></el-icon>
      <p class="empty-title">{{ emptyText }}</p>
      <p v-if="emptyHint" class="hint">{{ emptyHint }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as echarts from 'echarts'
import type { EChartsOption } from 'echarts'
import { C } from '@/utils/chart'

const props = withDefaults(
  defineProps<{
    option: EChartsOption
    height?: string
    loading?: boolean
    empty?: boolean
    emptyText?: string
    emptyHint?: string
  }>(),
  {
    height: '320px',
    loading: false,
    empty: false,
    emptyText: '当前条件下没有数据',
    emptyHint: '',
  },
)

const chartEl = ref<HTMLElement>()
let chart: echarts.ECharts | null = null
let observer: ResizeObserver | null = null

function render() {
  if (!chart || !props.option) return
  // notMerge=true：切换分类/周期时数组长度会变，合并模式会残留上一份 series
  chart.setOption(props.option, true)
}

onMounted(() => {
  if (!chartEl.value) return
  chart = echarts.init(chartEl.value)
  render()

  // 为什么不用 window.resize：侧边栏折叠、面板宽度变化时窗口尺寸没变，
  // ResizeObserver 监听的是容器本身，这才是"图跟着容器走"的正确做法。
  observer = new ResizeObserver(() => chart?.resize())
  observer.observe(chartEl.value)
})

watch(() => props.option, render, { deep: true })

/**
 * 空态时把画布清掉，只留下遮罩。
 * 不清的话会残留上一份数据的坐标轴/圆环 —— 看起来像"数据还在、只是被盖住了"，
 * 比直接空白更让人困惑。
 */
watch(
  () => props.empty,
  (v) => {
    if (!chart) return
    if (v) chart.clear()
    else render()
  },
)

watch(
  () => props.loading,
  (v) => {
    if (!chart) return
    if (v) {
      chart.showLoading('default', {
        text: '',
        color: C.brand,
        maskColor: 'rgba(10, 16, 28, 0.35)',
        spinnerRadius: 12,
        lineWidth: 2,
      })
    } else {
      chart.hideLoading()
    }
  },
)

onBeforeUnmount(() => {
  observer?.disconnect()
  observer = null
  chart?.dispose()
  chart = null
})
</script>

<style scoped>
.chart-wrap {
  position: relative;
  width: 100%;
}

.chart-canvas {
  width: 100%;
  height: 100%;
}

.empty-mask {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  color: var(--ae-muted);
  background: radial-gradient(circle at 50% 45%, rgba(23, 35, 58, 0.7), transparent 70%);
}

.empty-mask p {
  margin: 0;
}

.empty-title {
  font-size: 13px;
  color: var(--ae-text-2);
}
</style>
