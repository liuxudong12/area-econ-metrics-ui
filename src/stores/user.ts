import { defineStore } from 'pinia'
import { authApi } from '@/api/auth'
import type { Me, SysUser } from '@/api/types'

const USER_KEY = 'ae_user_id'

/**
 * 身份 store。
 *
 * 这个项目没有登录，后端从 X-User-Id 请求头解析身份 ——
 * 所以"当前用户"其实是前端的一个演示开关，而不是真实的鉴权状态。
 * 关键点：id 必须落到 localStorage，因为 axios 拦截器是从 localStorage 读的
 * （不依赖 store，避免 http ↔ store 循环依赖）。
 */
export const useUserStore = defineStore('user', {
  state: () => ({
    userId: Number(localStorage.getItem(USER_KEY) || 1),
    users: [] as SysUser[],
    me: null as Me | null,
    meMs: 0,
    loading: false,
    /** 每次切换身份 +1，页面用 watch 它来整页重新取数 */
    version: 0,
  }),

  getters: {
    currentUser(state): SysUser | undefined {
      return state.users.find((u) => u.id === state.userId)
    },
    /** 用于顶栏展示：REGION / 4301 */
    scopeLabel(state): string {
      if (!state.me) return '未知'
      const region = state.me.regionCode ? ` / ${state.me.regionCode}` : ''
      return `${state.me.dataScope}${region}`
    },
  },

  actions: {
    async bootstrap() {
      this.loading = true
      // 首次访问时把默认身份落盘，保证 http 拦截器每次都能读到
      if (!localStorage.getItem(USER_KEY)) {
        localStorage.setItem(USER_KEY, String(this.userId))
      }
      try {
        this.users = await authApi.users()
        // 存下来的 id 可能已经不在库里了（换了数据库），兜底到第一个
        if (this.users.length && !this.users.some((u) => u.id === this.userId)) {
          this.userId = this.users[0].id
          localStorage.setItem(USER_KEY, String(this.userId))
        }
        await this.loadMe()
      } finally {
        this.loading = false
      }
    },

    async loadMe() {
      const r = await authApi.me()
      this.me = r.data
      this.meMs = r.ms
    },

    async switchUser(id: number) {
      if (id === this.userId) return
      this.userId = id
      localStorage.setItem(USER_KEY, String(id))
      await this.loadMe()
      this.version += 1
    },
  },
})
