import { get, getTimed, post, upload, downloadFile } from './http'
import type { ErrorSummary, ExportTask, FactRow, ImportResult, Paged } from './types'

export const factApi = {
  /**
   * 明细分页。size 上限 200，超了后端直接报错（不静默截断）——
   * 所以前端的选择器最多给到 200，别给用户一个必然失败的选项。
   */
  page(page: number, size: number) {
    return getTimed<Paged<FactRow>>('/api/fact/page', { page, size })
  },
}

export const importApi = {
  /** 异步导入：立刻返回 taskId，后台线程池干活。返回耗时通常几十毫秒 */
  asyncImport(file: File) {
    return upload<ImportResult>('/api/import/async', file)
  },

  /** 同步导入，主要用来做"接单 5090ms vs 56ms"的对照 */
  syncImport(file: File, batchSize = 1) {
    return upload<ImportResult>('/api/import/sync', file, { batchSize })
  },

  task(taskId: number) {
    return get<ImportResult>(`/api/import/task/${taskId}`)
  },

  retry(taskId: number) {
    return post<ImportResult>(`/api/import/task/${taskId}/retry`)
  },

  errorSummary(taskId: number) {
    return get<ErrorSummary>(`/api/import/task/${taskId}/error-summary`)
  },

  downloadTemplate() {
    return downloadFile('/api/import/template', undefined, '指标数据导入模板.xlsx')
  },

  /**
   * 错误明细。scope=error 只导错误行，scope=all 导全部行（含错误标记）。
   * 目标文件必须存在，否则后端会返回错误 JSON。
   */
  downloadErrors(taskId: number, scope: 'error' | 'all' = 'error') {
    return downloadFile(`/api/import/task/${taskId}/errors`, { scope }, `导入错误明细-${taskId}.xlsx`)
  },
}

export interface FactExportQuery {
  regionCodePrefix?: string
  indicatorCode?: string
  periodType?: string
  periodFrom?: string
  periodTo?: string
}

export interface StatExportQuery {
  /** category / trend / top / yoy 四种之一 */
  kind: string
  category?: string
  periodType?: string
  periodCodes?: string
  basePeriod?: string
  currentPeriod?: string
  topN?: number
}

export const exportApi = {
  /** 同步导出（立刻开始下载）。小结果集用它，少两次请求 */
  fact(q: FactExportQuery) {
    return downloadFile('/api/export/fact', { ...q }, '指标明细.xlsx')
  },

  stat(q: StatExportQuery) {
    return downloadFile('/api/export/stat', { ...q }, `统计导出-${q.kind}.xlsx`)
  },

  dict(type: 'region' | 'indicator' | 'period') {
    return downloadFile('/api/export/dict', { type }, `字典-${type}.xlsx`)
  },
}

/**
 * 异步导出：提交 → 轮询 → 下载。
 *
 * 三个接口的分工：
 *   POST /api/export/task/{fact|stat|dict}  接单，10~30ms 返回 taskId
 *   GET  /api/export/task/{id}              查状态（含 progress）
 *   GET  /api/export/task/{id}/download     取文件
 *
 * 【为什么提交用 POST 却把参数放在 query 里】
 * 因为参数形状和同步导出的 GET 完全一致，直接复用同一套后端校验
 * （ExportParams.validatePeriodType 等）。改成 JSON body 就要在后端维护两套入参结构，
 * 而这两套迟早会不一致 —— 那种"同步能导、异步报参数错"的 bug 最难查。
 * POST + query 的语义也没问题：它不是"幂等查询"，而是"创建一个任务"。
 */
export const exportTaskApi = {
  submitFact(q: FactExportQuery) {
    return post<ExportTask>('/api/export/task/fact', undefined, { params: clean(q) })
  },

  submitStat(q: StatExportQuery) {
    return post<ExportTask>('/api/export/task/stat', undefined, { params: clean(q) })
  },

  submitDict(type: 'region' | 'indicator' | 'period') {
    return post<ExportTask>('/api/export/task/dict', undefined, { params: { type } })
  },

  get(taskId: number) {
    return get<ExportTask>(`/api/export/task/${taskId}`)
  },

  /** 我的最近任务。刷新页面后靠它把列表捞回来 */
  recent(limit = 10) {
    return get<ExportTask[]>('/api/export/task/recent', { limit })
  },

  cancel(taskId: number) {
    return post<ExportTask>(`/api/export/task/${taskId}/cancel`)
  },

  /** 文件下载走的还是 blob 通道：身份在请求头里，普通链接带不上 */
  download(task: ExportTask) {
    return downloadFile(
      `/api/export/task/${task.id}/download`,
      undefined,
      task.fileName || `导出结果-${task.id}.xlsx`,
    )
  },
}

/** 去掉空串和 undefined —— 后端把空串当"没传"，但拼在 query 里会变成 `periodFrom=`，读起来容易误会 */
function clean<T extends object>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null || v === '') continue
    out[k] = v
  }
  return out
}
