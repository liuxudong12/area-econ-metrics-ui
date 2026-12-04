import { get, getTimed } from './http'
import type { PeriodMetricStat, RegionMetricStat, RegionRank, RegionYoy } from './types'

export interface StatQuery {
  category: string
  /** Y / Q / M —— 后端是白名单校验，传 "年" 会直接报错 */
  periodType: string
  /** 年：2024；季：2024Q1；月：2024-01。注意不是年份，传错不报错只是查不到 */
  periodCodes: string[]
}

/** 三个接口都收逗号分隔的字符串，这里统一转一次，避免每个页面各写一遍 */
function toParams(q: StatQuery) {
  return {
    category: q.category,
    periodType: q.periodType,
    periodCodes: q.periodCodes.join(','),
  }
}

export const statApi = {
  /** 按区域汇总（大屏柱状图的数据源） */
  categorySummary(q: StatQuery) {
    return getTimed<RegionMetricStat[]>('/api/stat/category-summary', toParams(q))
  },

  /** 按周期汇总（趋势折线） */
  trend(q: StatQuery) {
    return getTimed<PeriodMetricStat[]>('/api/stat/trend', toParams(q))
  },

  /** TOP N（带名次与占比） */
  topRegions(q: StatQuery, topN: number) {
    return getTimed<RegionRank[]>('/api/stat/top-regions', { ...toParams(q), topN })
  },

  /** 同比 / 环比。basePeriod 与 currentPeriod 相同会被后端直接拒掉 */
  yoy(category: string, periodType: string, basePeriod: string, currentPeriod: string) {
    return getTimed<RegionYoy[]>('/api/stat/yoy', {
      category,
      periodType,
      basePeriod,
      currentPeriod,
    })
  },

  /** 缓存累计命中率，返回的是一句话，不是 JSON */
  cacheStats() {
    return get<string>('/api/stat/cache-stats')
  },
}
