import axios, { type AxiosRequestConfig } from 'axios'
import { ElMessage } from 'element-plus'
import type { Timed } from './types'

/**
 * 全局唯一的 axios 实例。
 *
 * 这里有三个和后端强相关的约定，写错任何一个都会"看起来正常但结果不对"：
 *
 * ① 身份走请求头 X-User-Id。
 *    后端没有登录，UserContextInterceptor 从请求头解析身份，缺失直接 401。
 *    所以每个请求都必须带，且**必须从 localStorage 读**（不能读内存变量）——
 *    否则刷新页面后会变成"身份为空"，全站 401。
 *
 * ② 返回体统一是 { code, message, data }，code=0 才算成功。
 *    业务异常（比如 topN 超过 100）也是 HTTP 200 + code=500，
 *    如果不在这里判 code，页面会拿到 undefined 然后崩在渲染层，报错信息全丢。
 *
 * ③ 文件下载必须用 responseType: 'blob'。
 *    而且要想读到中文文件名，后端得设 Access-Control-Expose-Headers —— 本项目已经设了
 *    （ExportServiceImpl.java:666），所以这里能直接解 Content-Disposition。
 */
const http = axios.create({
  baseURL: import.meta.env.VITE_API_BASE || '',
  timeout: 30_000,
})

const USER_KEY = 'ae_user_id'

http.interceptors.request.use((config) => {
  /**
   * 首次访问时 localStorage 是空的 —— 如果这里直接 return 不带头，
   * 后端 UserContextInterceptor 会对所有 /api/** 返回 401，
   * 表现出来就是"页面能打开、但所有数字都是 0"。
   * 所以兜底到 1（sql/09-数据权限.sql 里第一条就是 admin，dataScope=ALL），
   * 保证任何时刻请求都有身份。
   */
  const userId = localStorage.getItem(USER_KEY) || '1'
  // 已经显式指定身份（对比实验要用不同用户并发请求）就不要覆盖
  if (!config.headers.has('X-User-Id')) {
    config.headers.set('X-User-Id', userId)
  }
  return config
})

http.interceptors.response.use(
  (resp) => {
    // blob 请求原样返回，交给 downloadFile 自己判断是不是错误 JSON
    if (resp.config.responseType === 'blob') return resp

    const body = resp.data
    if (body && typeof body === 'object' && 'code' in body) {
      if (body.code === 0) return body.data
      const msg = body.message || `请求失败（code=${body.code}）`
      ElMessage.error(msg)
      return Promise.reject(new Error(msg))
    }
    // /ping 返回的是纯文本 "pong"，没有包装体
    return body
  },
  (error) => {
    if (axios.isCancel(error)) return Promise.reject(error)

    const status = error.response?.status
    if (status === 401) {
      ElMessage.warning('缺少身份信息，请在右上角重新选择用户')
      // 用事件而不是直接跳路由：http 层不该知道路由的存在，否则会形成循环依赖
      window.dispatchEvent(new CustomEvent('ae:unauthorized'))
    } else {
      const data = error.response?.data
      const msg =
        (data && typeof data === 'object' && (data.message || data.msg)) ||
        error.message ||
        '网络异常'
      ElMessage.error(String(msg))
    }
    return Promise.reject(error)
  },
)

export async function get<T>(url: string, params?: Record<string, unknown>): Promise<T> {
  return (await http.get(url, { params })) as unknown as T
}

/** 顺便把请求耗时带回去。页面上那些 "本次 12 ms" 就是这么来的，不是写死的。 */
export async function getTimed<T>(url: string, params?: Record<string, unknown>): Promise<Timed<T>> {
  const t0 = performance.now()
  const data = (await http.get(url, { params })) as unknown as T
  return { data, ms: Math.round(performance.now() - t0) }
}

export async function post<T>(
  url: string,
  data?: unknown,
  config?: AxiosRequestConfig,
): Promise<T> {
  return (await http.post(url, data, config)) as unknown as T
}

export async function put<T>(url: string, data?: unknown): Promise<T> {
  return (await http.put(url, data)) as unknown as T
}

/**
 * 以指定身份发起请求 —— 权限对比页专用。
 *
 * 后端身份是从 X-User-Id 头解析的，所以"同时以四个人身份查同一个接口"
 * 只需要在请求级别覆盖这个头，不用真的切换登录态。这也是本项目没有登录的副作用之一：
 * 它让"权限对比"这个演示变得异常简单。
 */
export async function getAs<T>(
  url: string,
  params: Record<string, unknown> | undefined,
  userId: number,
): Promise<T> {
  return (await http.get(url, {
    params,
    headers: { 'X-User-Id': String(userId) },
  })) as unknown as T
}

export async function del<T>(url: string): Promise<T> {
  return (await http.delete(url)) as unknown as T
}

/** 上传。注意不要手动设 Content-Type，浏览器要自己补 multipart 的 boundary。 */
export async function upload<T>(
  url: string,
  file: File,
  params?: Record<string, unknown>,
): Promise<T> {
  const form = new FormData()
  form.append('file', file)
  return (await http.post(url, form, { params, timeout: 120_000 })) as unknown as T
}

export interface DownloadResult {
  fileName: string
  bytes: number
  ms: number
}

/**
 * 文件下载。
 *
 * 一个容易忽略的点：导出接口失败时，后端返回的是 JSON（Result 包装），
 * 但因为 responseType=blob，浏览器把它当二进制塞进 Blob —— 直接 a.click()
 * 会下载出一个名字叫 report.xlsx、内容是 {"code":500,...} 的假文件。
 * 所以要读 blob.type 判断一下，是 JSON 就解析出 message 弹出来。
 */
export async function downloadFile(
  url: string,
  params: Record<string, unknown> | undefined,
  fallbackName: string,
): Promise<DownloadResult> {
  const t0 = performance.now()
  const resp = await http.get(url, { params, responseType: 'blob', timeout: 300_000 })
  const blob = resp.data as Blob

  if (blob.type && blob.type.includes('application/json')) {
    const text = await blob.text()
    let msg = '导出失败'
    try {
      msg = JSON.parse(text)?.message || msg
    } catch {
      /* 不是 JSON 就保留默认文案 */
    }
    ElMessage.error(msg)
    throw new Error(msg)
  }

  const fileName = parseFileName(resp.headers['content-disposition'] as string | undefined) || fallbackName
  const href = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = href
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(href), 2000)

  return { fileName, bytes: blob.size, ms: Math.round(performance.now() - t0) }
}

/** 后端用的是 RFC 5987 的 filename*=UTF-8''xxx，中文名才不会乱码。 */
function parseFileName(disposition?: string): string | null {
  if (!disposition) return null
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(disposition)
  if (utf8?.[1]) {
    try {
      return decodeURIComponent(utf8[1].trim())
    } catch {
      return utf8[1]
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(disposition)
  return plain?.[1] ? plain[1].trim() : null
}

export default http
