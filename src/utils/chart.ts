import type { EChartsOption } from 'echarts'

/**
 * ECharts 的公共样式。
 *
 * 深色页面上最容易翻车的是这两件事：
 * ① 轴线和文字还用默认的浅色主题 → 白底黑字，配深色背景很难看；
 * ② 每张图各写一遍颜色 → 五个页面的蓝不是同一个蓝。
 * 所以统一在这里定义，页面只关心数据。
 */
export const C = {
  brand: '#3d8bfd',
  cyan: '#22d3ee',
  violet: '#a78bfa',
  amber: '#f0b429',
  pink: '#f472b6',
  text: '#e7eefb',
  muted: '#8ba0bd',
  grid: '#1e2c43',
  /** 国内习惯：涨红跌绿 */
  up: '#ff5c5c',
  down: '#16c784',
} as const

export const PALETTE = [C.brand, C.cyan, C.violet, C.amber, C.pink, '#34d399', '#60a5fa', '#fb923c']

export function tooltip(): EChartsOption['tooltip'] {
  return {
    backgroundColor: 'rgba(13,21,35,.94)',
    borderColor: '#2a3b57',
    borderWidth: 1,
    textStyle: { color: C.text, fontSize: 12 },
    extraCssText: 'box-shadow:0 8px 24px rgba(0,0,0,.45);border-radius:8px;',
  }
}

export function categoryAxis(extra: Record<string, unknown> = {}) {
  return {
    type: 'category' as const,
    axisLine: { lineStyle: { color: C.grid } },
    axisTick: { show: false },
    axisLabel: { color: C.muted, fontSize: 11 },
    ...extra,
  }
}

export function valueAxis(extra: Record<string, unknown> = {}) {
  return {
    type: 'value' as const,
    axisLine: { show: false },
    axisTick: { show: false },
    splitLine: { lineStyle: { color: C.grid, type: 'dashed' as const } },
    axisLabel: {
      color: C.muted,
      fontSize: 11,
      formatter: (v: number) => {
        const abs = Math.abs(v)
        if (abs >= 1e8) return `${(v / 1e8).toFixed(1)}亿`
        if (abs >= 1e4) return `${(v / 1e4).toFixed(0)}万`
        return String(v)
      },
    },
    ...extra,
  }
}

/** 线性渐变填充，柱状/面积图共用 */
export function gradient(color: string, from = 0.55, to = 0.02) {
  return {
    type: 'linear' as const,
    x: 0,
    y: 0,
    x2: 0,
    y2: 1,
    colorStops: [
      { offset: 0, color: hexA(color, from) },
      { offset: 1, color: hexA(color, to) },
    ],
  }
}

/** #3d8bfd + 透明度 → rgba()。ECharts 的 colorStops 不吃 8 位 hex */
export function hexA(hex: string, alpha: number): string {
  const h = hex.replace('#', '')
  const r = parseInt(h.slice(0, 2), 16)
  const g = parseInt(h.slice(2, 4), 16)
  const b = parseInt(h.slice(4, 6), 16)
  return `rgba(${r},${g},${b},${alpha})`
}
