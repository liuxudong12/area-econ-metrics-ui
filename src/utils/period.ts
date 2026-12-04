/**
 * 周期编码生成。
 *
 * 后端的 period_code 是"编码"不是年份，三种类型的格式完全不同：
 *   年 → 2024
 *   季 → 2024Q1
 *   月 → 2024-01
 * 传错格式**不会报错，只会返回空数组**（StatController 的注释里专门标了这个坑），
 * 所以前端不能给用户一个自由输入框，必须用下拉选。
 */

export const PERIOD_TYPES = [
  { value: 'Y', label: '年' },
  { value: 'Q', label: '季' },
  { value: 'M', label: '月' },
] as const

export type PeriodType = 'Y' | 'Q' | 'M'

/** 数据集覆盖 2011–2026（16 年 = 64 季 = 192 月，合计 272 个周期） */
export const YEAR_FROM = 2011
export const YEAR_TO = 2026

export function periodOptions(type: PeriodType): { value: string; label: string }[] {
  const years: number[] = []
  for (let y = YEAR_TO; y >= YEAR_FROM; y--) years.push(y)

  if (type === 'Y') {
    return years.map((y) => ({ value: String(y), label: `${y} 年` }))
  }
  if (type === 'Q') {
    const out: { value: string; label: string }[] = []
    for (const y of years) {
      for (let q = 4; q >= 1; q--) out.push({ value: `${y}Q${q}`, label: `${y} Q${q}` })
    }
    return out
  }
  const out: { value: string; label: string }[] = []
  for (const y of years) {
    for (let m = 12; m >= 1; m--) {
      const mm = String(m).padStart(2, '0')
      out.push({ value: `${y}-${mm}`, label: `${y}-${mm}` })
    }
  }
  return out
}

/** 默认选中值：年看近 3 年，季看近 4 季，月看近 6 个月 —— 都是"一屏能画完"的量 */
export function defaultPeriods(type: PeriodType): string[] {
  const all = periodOptions(type).map((o) => o.value)
  const take = type === 'Y' ? 3 : type === 'Q' ? 4 : 6
  // options 是倒序（新→旧），取前 take 个再翻回正序，图表 X 轴才是从左到右递增
  return all.slice(0, take).reverse()
}

/** 上一个周期，用来在趋势表里算环比。'2024Q1' → '2023Q4'，'2024-01' → '2023-12' */
export function prevPeriod(code: string, type: PeriodType): string | null {
  if (type === 'Y') {
    const y = Number(code)
    return Number.isFinite(y) ? String(y - 1) : null
  }
  if (type === 'Q') {
    const m = /^(\d{4})Q([1-4])$/.exec(code)
    if (!m) return null
    const y = Number(m[1])
    const q = Number(m[2])
    return q === 1 ? `${y - 1}Q4` : `${y}Q${q - 1}`
  }
  const m = /^(\d{4})-(\d{2})$/.exec(code)
  if (!m) return null
  const y = Number(m[1])
  const mo = Number(m[2])
  return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, '0')}`
}
