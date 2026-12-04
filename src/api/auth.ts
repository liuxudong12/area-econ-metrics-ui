import { get, getTimed } from './http'
import type { Me, ScopeItem, SysUser } from './types'

export const authApi = {
  /** 我是谁。排查"数据不对"时第一个要看的接口，比查 SQL 快得多 */
  me() {
    return getTimed<Me>('/api/auth/me')
  },

  /**
   * 花名册。这个接口在后端被 excludePathPatterns 放行了，不需要 X-User-Id ——
   * 否则就成了鸡生蛋：没有身份就拿不到用户列表，没有用户列表就选不了身份。
   */
  users() {
    return get<SysUser[]>('/api/auth/users')
  },

  /** 权限标注清单：哪些 Mapper 方法被 @DataScope 保护了 */
  dataScope() {
    return get<ScopeItem[]>('/api/auth/data-scope')
  },

  /** 改写开销，返回一句话："改写次数=214 累计耗时=38.6ms 平均每条=0.180ms" */
  dataScopeStats() {
    return get<string>('/api/auth/data-scope-stats')
  },
}
