import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'

/**
 * 为什么要走 proxy 而不是让浏览器直连后端？
 *
 * 后端 WebConfig 只注册了 UserContextInterceptor，**没有配 CORS**。
 * 前端 dev server 在 5173，后端在 18080，是两个源，浏览器会直接拦掉响应。
 * 两个解法：
 *   ① 后端加 CorsRegistry —— 要改后端，而且上线时反而多一层暴露面；
 *   ② 前端 dev 用 proxy 转发 —— 浏览器只看到同源 5173，根本不存在跨域。
 * 选 ②，后端一行不用动。生产环境用 Nginx 同源反代，语义也一致。
 */
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const target = env.VITE_API_TARGET || 'http://127.0.0.1:18080'

  return {
    plugins: [vue()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      port: 5173,
      host: '127.0.0.1',
      proxy: {
        // 两个前缀：/api 是业务接口，/ping 是健康检查（后端返回纯文本，不是 JSON）
        '/api': { target, changeOrigin: true },
        '/ping': { target, changeOrigin: true },
      },
    },
    build: {
      outDir: 'dist',
      chunkSizeWarningLimit: 1500,
      rollupOptions: {
        output: {
          // ECharts 和 Element Plus 体积大但很少变，单独切片让浏览器缓存更有效
          manualChunks: {
            echarts: ['echarts'],
            element: ['element-plus'],
          },
        },
      },
    },
  }
})
