import { createRouter, createWebHashHistory } from 'vue-router'
import AppLayout from '@/layouts/AppLayout.vue'

/**
 * 用 hash 模式而不是 history 模式。
 *
 * 原因很实际：这个前端最终的交付形态是"打包成 dist，扔进后端 static 或任意静态服务器"。
 * history 模式要求服务器把未知路径全部重写到 index.html，
 * 少配一条 Nginx try_files 就整站 404；hash 模式不需要任何服务端配合，
 * 双击 dist/index.html 都能跑起来。演示场景下这个便利性比"URL 好看"重要。
 */
const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: '/',
      component: AppLayout,
      redirect: '/dashboard',
      children: [
        {
          path: 'dashboard',
          name: 'dashboard',
          component: () => import('@/views/DashboardView.vue'),
          meta: { title: '概览大屏', sub: '四个统计接口拼成的一块屏，每块都标了本次真实耗时' },
        },
        {
          path: 'trend',
          name: 'trend',
          component: () => import('@/views/TrendView.vue'),
          meta: { title: '趋势分析', sub: '按周期看走势；加联合索引后从 133 ms 降到 9.7 ms 的就是这个接口' },
        },
        {
          path: 'rank',
          name: 'rank',
          component: () => import('@/views/RankView.vue'),
          meta: { title: '区域排行', sub: 'TOP N 排行，用窗口函数一次算出名次与占比' },
        },
        {
          path: 'yoy',
          name: 'yoy',
          component: () => import('@/views/YoyView.vue'),
          meta: { title: '同比 / 环比', sub: '基期与当期对比；基期无数据时增长率显示 --，而不是 0%' },
        },
        {
          path: 'fact',
          name: 'fact',
          component: () => import('@/views/FactView.vue'),
          meta: { title: '明细数据', sub: '分页 total 是行级权限最直接的证据：同一页，admin 489,600 / changsha 35,904' },
        },
        {
          path: 'import',
          name: 'import',
          component: () => import('@/views/ImportView.vue'),
          meta: { title: '数据导入', sub: '异步接单 → 线程池执行 → 轮询进度 → 错误明细闭环' },
        },
        {
          path: 'export',
          name: 'export',
          component: () => import('@/views/ExportView.vue'),
          meta: { title: '数据导出', sub: '游标分页 + 流式写出；同一个接口换个 kind 就能导出四种统计' },
        },
        {
          path: 'base',
          name: 'base',
          component: () => import('@/views/BaseDataView.vue'),
          meta: { title: '基础数据', sub: '区域维表与指标字典，事实表的两条外键都指向这里' },
        },
        {
          path: 'security',
          name: 'security',
          component: () => import('@/views/SecurityView.vue'),
          meta: { title: '权限对比', sub: '同一接口、同样参数、四种身份 —— 数字不一样，才说明权限真的生效了' },
        },
      ],
    },
  ],
})

export default router
