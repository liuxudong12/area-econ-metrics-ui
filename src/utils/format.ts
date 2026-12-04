/** 展示层格式化。所有金额都走字符串 → number 的显式转换，不做隐式运算。 */

export function toNum(v: number | string | null | undefined): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : null
}

/** 千分位 + 固定小数位。null 一律显示 "--"，不显示 0（0 和"没有数据"是两件事） */
export function fmtNumber(v: number | string | null | undefined, digits = 2): string {
  const n = toNum(v)
  if (n === null) return '--'
  return n.toLocaleString('zh-CN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

/** KPI 卡片用：超过 1 亿显示"亿"，超过 1 万显示"万" */
export function fmtCompact(v: number | string | null | undefined): string {
  const n = toNum(v)
  if (n === null) return '--'
  const abs = Math.abs(n)
  if (abs >= 1e8) return `${(n / 1e8).toFixed(2)} 亿`
  if (abs >= 1e4) return `${(n / 1e4).toFixed(2)} 万`
  return n.toLocaleString('zh-CN', { maximumFractionDigits: 2 })
}

/**
 * 排行接口的 share 字段。
 *
 * ⚠️ 注意量纲：后端 SQL 里已经 `ROUND(totalValue / SUM(...) * 100, 2)`，
 * 返回的 1.03 表示 **1.03%**，不是 0.0103。
 * 第一版这里按 0~1 的比率又乘了一次 100，页面上出现了 "103.00%" —— 数据没错，是展示层错了。
 */
export function fmtShare(v: number | null | undefined, digits = 2): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '--'
  return `${v.toFixed(digits)}%`
}

/** growthRate 已经是百分数（12.34 表示 12.34%），不要再乘 100 */
export function fmtRate(v: number | null | undefined, digits = 2): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '--'
  const sign = v > 0 ? '+' : ''
  return `${sign}${v.toFixed(digits)}%`
}

export function fmtBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes < 0) return '--'
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(2)} MB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${bytes} B`
}

export function fmtMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return '--'
  if (ms < 1000) return `${Math.round(ms)} ms`
  return `${(ms / 1000).toFixed(2)} s`
}

/**
 * 涨跌配色。
 * 国内习惯：涨 = 红，跌 = 绿。和欧美正好相反，这里默认按国内来。
 */
export function growthClass(v: number | null | undefined): 'up' | 'down' | 'flat' {
  if (v === null || v === undefined || !Number.isFinite(v) || v === 0) return 'flat'
  return v > 0 ? 'up' : 'down'
}

export const IMPORT_STATUS: Record<string, { label: string; type: 'info' | 'warning' | 'success' | 'danger' | 'primary' }> = {
  PENDING: { label: '排队中', type: 'info' },
  RUNNING: { label: '导入中', type: 'warning' },
  SUCCESS: { label: '成功', type: 'success' },
  FAILED: { label: '失败', type: 'danger' },
}

export function statusMeta(status?: string | null) {
  if (!status) return { label: '未知', type: 'info' as const }
  return IMPORT_STATUS[status] || { label: status, type: 'info' as const }
}

/** 区域层级：1 省 / 2 市 / 3 区县（GB/T 2260 的前缀结构） */
export function levelLabel(level: number): string {
  return level === 1 ? '省' : level === 2 ? '市' : level === 3 ? '区县' : `L${level}`
}
