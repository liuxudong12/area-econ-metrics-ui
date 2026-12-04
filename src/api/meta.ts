import { del, get, post, put } from './http'
import type { Indicator, Paged, Region } from './types'

export interface RegionSaveReq {
  id?: number
  regionCode: string
  regionName: string
  parentCode?: string | null
  regionLevel: number
  sort?: number
}

export const metaApi = {
  /** 指标分类（工业 / 农业 …），大屏的分类选择器用它 */
  indicatorCategories() {
    return get<string[]>('/api/indicator/categories')
  },

  indicatorList(category?: string) {
    return get<Indicator[]>('/api/indicator/list', category ? { category } : undefined)
  },

  regionList(level?: number) {
    return get<Region[]>('/api/region/list', level ? { level } : undefined)
  },

  /**
   * 区域分页。注意参数名是 pageNum / pageSize ——
   * 和明细接口的 page / size 不一样，两个接口不是一个人写的风格，别记混。
   */
  regionPage(pageNum: number, pageSize: number, keyword?: string) {
    return get<Paged<Region>>('/api/region/page', { pageNum, pageSize, keyword })
  },

  createRegion(body: RegionSaveReq) {
    return post<number>('/api/region', body)
  },

  updateRegion(body: RegionSaveReq) {
    return put<boolean>('/api/region', body)
  },

  deleteRegion(id: number) {
    return del<boolean>(`/api/region/${id}`)
  },
}
