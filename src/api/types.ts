/**
 * 后端所有返回对象的结构。
 *
 * 这里刻意手写而不是用代码生成：接口一共 32 个，字段也简单，
 * 手写的成本比配一套 openapi 生成器低，而且能顺手把"哪个字段可能是 null"标出来。
 *
 * 关于金额字段：后端是 BigDecimal，Jackson 默认序列化成 JSON number。
 * 但 JS 的 number 只有 53 位精度，48 万行里聚合出来的值可能很大，
 * 所以类型写成 number | string，进入图表前再统一 Number()。
 */

export interface RegionMetricStat {
  regionCode: string
  regionName: string
  totalValue: number | string | null
}

export interface PeriodMetricStat {
  periodCode: string
  totalValue: number | string | null
}

export interface RegionRank {
  regionCode: string
  regionName: string
  totalValue: number | string | null
  rankNo: number
  /** 占比，已经是百分数（SQL 里 ×100 了，1.03 表示 1.03%），不要再乘 100 */
  share: number | null
}

export interface RegionYoy {
  regionCode: string
  regionName: string
  currentValue: number | string | null
  baseValue: number | string | null
  growth: number | string | null
  /** 基期无数据时为 null —— 前端必须显示 "--"，不能显示 0% */
  growthRate: number | null
}

export interface FactRow {
  id: number
  regionCode: string
  indicatorCode: string
  periodCode: string
  periodType: string
  indicatorValue: number | string | null
  dataSource?: string | null
  remark?: string | null
  deleted?: number
  createTime?: string
  updateTime?: string
}

export interface Paged<T> {
  total: number
  pages: number
  current: number
  size: number
  records: T[]
}

export interface SysUser {
  id: number
  username: string
  displayName: string
  roleCode: string
  dataScope: string
  regionCode: string | null
  header?: string
}

export interface Me {
  id: number
  username: string
  displayName: string
  roleCode: string
  dataScope: string
  regionCode: string | null
  /** 缓存 key 里的权限指纹：ALL / R4301 / NONE，和后端 LoginUser.scopeKey() 一致 */
  scopeKey: string
  isAllScope: boolean
}

export interface ImportResult {
  taskId: number | null
  status: string | null
  totalRows: number | null
  successRows: number | null
  errorRows: number | null
  errors: string[] | null
  elapsedMs: number | null
  batchSize?: number | null
  retryCount?: number | null
  nextRetryTime?: string | null
  errorReportAvailable?: boolean | null
  errorReportUrl?: string | null
  message?: string | null
  /** 后端不返回文件名，前端提交时自己带上，只用于展示 */
  fileName?: string
}

export interface ErrorTypeStat {
  errorType: string
  errorTypeLabel: string
  count: number
  percent: number
}

export interface ErrorSummary {
  taskId: number
  fileName: string
  status: string
  totalRows: number
  errorRows: number
  recordedRows: number
  /** 错误明细超过落库上限时为 true，页面上要提示"只落了一部分" */
  truncated: boolean
  byType: ErrorTypeStat[]
}

export interface Region {
  id: number
  regionCode: string
  regionName: string
  parentCode: string | null
  regionLevel: number
  sort: number
  createTime?: string
  updateTime?: string
}

export interface Indicator {
  id: number
  indicatorCode: string
  indicatorName: string
  parentCode: string | null
  category: string
  unit: string
  /** 1 = 叶子指标（存事实数据），0 = 汇总节点（不存数据） */
  valueType: number
  sort: number
}

export interface ScopeItem {
  mapper: string
  method: string
  verdict: 'PROTECTED' | 'SUSPECT' | 'WRITE' | string
  note: string
}

/** 带耗时的返回值。前端也想证明"这个接口到底多快"，而不是只信 README。 */
export interface Timed<T> {
  data: T
  ms: number
}

/**
 * 异步导出任务。
 *
 * 状态机只有四条边，前端据此决定"继续轮询 / 显示下载 / 显示错误"：
 *   PENDING ─→ RUNNING ─→ SUCCESS
 *      └─────────┴──────→ FAILED
 */
export interface ExportTask {
  id: number
  /** FACT / STAT_CATEGORY / STAT_TREND / STAT_TOP / STAT_YOY / DICT_* */
  taskType: string
  /** 类型的中文名，后端给的 —— 前端不维护映射表，免得两边文案对不上 */
  typeLabel: string
  /** 参数摘要，列表里一行说明这个任务是什么条件 */
  params: string | null
  status: 'PENDING' | 'RUNNING' | 'SUCCESS' | 'FAILED'
  /** 0~100，95 封顶，成功才给 100 */
  progress: number
  totalRows: number
  fileName: string | null
  fileSize: number | null
  /** 生成耗时 */
  costMs: number | null
  /** 接单耗时，只有提交那一次的响应里有 */
  acceptMs: number | null
  errorMsg: string | null
  ownerUserId: number
  ownerName: string
  /** SUCCESS 之后才有；注意它要带 X-User-Id 头去取，不能直接粘浏览器里 */
  downloadUrl: string | null
  createTime: string
  finishTime: string | null
}
