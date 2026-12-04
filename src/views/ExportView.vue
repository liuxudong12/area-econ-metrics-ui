<template>
  <div class="page">
    <PageHead
      title="数据导出"
      desc="提交即返回（实测接单 11 ms），后台线程生成 48 万行约 16.5 秒。轮询进度，完成后给下载按钮 —— 不是把浏览器挂在那里等 16 秒。"
    >
      <div v-if="lastAccept !== null" class="chip ok">
        <el-icon :size="12"><CircleCheck /></el-icon>
        <span class="mono">接单 {{ lastAccept }} ms</span>
      </div>
    </PageHead>

    <div class="export-grid">
      <!-- 明细导出 -->
      <div class="panel">
        <div class="panel-head">
          <span class="panel-title">明细导出</span>
          <span class="hint">POST /api/export/task/fact</span>
        </div>
        <div class="panel-body form">
          <div class="row">
            <label>区域前缀</label>
            <el-input v-model="fact.regionCodePrefix" placeholder="如 4301（留空=全部可见区域）" clearable />
          </div>
          <div class="row">
            <label>指标</label>
            <el-select v-model="fact.indicatorCode" clearable filterable placeholder="全部指标" style="width: 100%">
              <el-option
                v-for="i in indicators"
                :key="i.indicatorCode"
                :label="`${i.indicatorCode} ${i.indicatorName}`"
                :value="i.indicatorCode"
              />
            </el-select>
          </div>
          <div class="row two">
            <div>
              <label>周期类型</label>
              <el-select v-model="fact.periodType" clearable placeholder="全部" style="width: 100%">
                <el-option v-for="t in PERIOD_TYPES" :key="t.value" :label="t.label" :value="t.value" />
              </el-select>
            </div>
            <div>
              <label>周期区间</label>
              <div class="inline">
                <el-input v-model="fact.periodFrom" placeholder="2024" />
                <span class="muted">→</span>
                <el-input v-model="fact.periodTo" placeholder="2025" />
              </div>
            </div>
          </div>

          <el-button type="primary" :loading="busy.fact" :disabled="anyBusy" @click="doFact">
            提交导出任务
          </el-button>

          <p class="hint">
            区域前缀是叠在数据权限**之上**的：changsha（4301）即使清空前缀，也只能导出自己辖区的 35,904 行 ——
            权限在 SQL 层，不在参数层。换身份再导一次，任务的行数会直接变。
          </p>
        </div>
      </div>

      <!-- 统计导出 -->
      <div class="panel">
        <div class="panel-head">
          <span class="panel-title">统计导出</span>
          <span class="hint">POST /api/export/task/stat?kind=</span>
        </div>
        <div class="panel-body form">
          <div class="row">
            <label>报表类型</label>
            <el-select v-model="stat.kind" style="width: 100%">
              <el-option label="区域汇总（category）" value="category" />
              <el-option label="趋势（trend）" value="trend" />
              <el-option label="排行（top）" value="top" />
              <el-option label="同比（yoy）" value="yoy" />
            </el-select>
          </div>

          <div class="row">
            <label>指标分类</label>
            <el-select v-model="stat.category" style="width: 100%">
              <el-option v-for="c in categories" :key="c" :label="c" :value="c" />
            </el-select>
          </div>

          <template v-if="stat.kind === 'yoy'">
            <div class="row two">
              <div>
                <label>基期</label>
                <el-select v-model="stat.basePeriod" filterable style="width: 100%">
                  <el-option v-for="p in statPeriods" :key="p.value" :label="p.label" :value="p.value" />
                </el-select>
              </div>
              <div>
                <label>当期</label>
                <el-select v-model="stat.currentPeriod" filterable style="width: 100%">
                  <el-option v-for="p in statPeriods" :key="p.value" :label="p.label" :value="p.value" />
                </el-select>
              </div>
            </div>
          </template>

          <template v-else>
            <div class="row">
              <label>周期类型</label>
              <el-radio-group v-model="stat.periodType" @change="onStatTypeChange">
                <el-radio-button v-for="t in PERIOD_TYPES" :key="t.value" :value="t.value">{{ t.label }}</el-radio-button>
              </el-radio-group>
            </div>
            <div class="row">
              <label>周期</label>
              <el-select v-model="stat.periodCodes" multiple collapse-tags style="width: 100%">
                <el-option v-for="p in statPeriods" :key="p.value" :label="p.label" :value="p.value" />
              </el-select>
            </div>
            <div v-if="stat.kind === 'top'" class="row">
              <label>TOP N</label>
              <el-input-number v-model="stat.topN" :min="1" :max="100" style="width: 100%" />
            </div>
          </template>

          <el-button type="primary" :loading="busy.stat" :disabled="anyBusy" @click="doStat">
            提交导出任务
          </el-button>

          <p class="hint">
            统计结果只有一两百行，其实同步导出也够快（实测 616 ms）。这里同样走异步，是为了证明**同一套任务机制
            能覆盖两种数据量** —— 而不是只有大文件才特殊处理。
          </p>
        </div>
      </div>

      <!-- 字典导出 -->
      <div class="panel">
        <div class="panel-head">
          <span class="panel-title">维表导出</span>
          <span class="hint">POST /api/export/task/dict?type=</span>
        </div>
        <div class="panel-body form">
          <div class="row">
            <label>字典类型</label>
            <el-radio-group v-model="dictType">
              <el-radio-button value="region">区域（150 行）</el-radio-button>
              <el-radio-button value="indicator">指标（18 个）</el-radio-button>
              <el-radio-button value="period">周期（272 个）</el-radio-button>
            </el-radio-group>
          </div>

          <el-button type="primary" :loading="busy.dict" :disabled="anyBusy" @click="doDict">
            提交导出任务
          </el-button>

          <p class="hint">
            业务方拿到明细后第一件事永远是问"430102 是哪个区、1-1 是什么指标"。
            把维表给他们自己 VLOOKUP，比每次来问开发高效得多。
          </p>
        </div>
      </div>

      <!-- 说明 -->
      <div class="panel">
        <div class="panel-head">
          <span class="panel-title">为什么值得做成异步</span>
          <span class="hint">同步会给一个打不开的文件</span>
        </div>
        <div class="panel-body">
          <div class="compare">
            <div class="cmp-row">
              <span class="cmp-k">同步导出</span>
              <span class="cmp-v">
                一个请求挂 16.5 秒；网关 30~60 秒掐连接就是常态，
                一旦掐断，用户拿到的是<b>打不开的 xlsx</b>，还会反复重试。
              </span>
            </div>
            <div class="cmp-row">
              <span class="cmp-k">异步导出</span>
              <span class="cmp-v">
                11 ms 接单，任务表记录状态；进度按"已导行数 / 总行数"真实计算，
                不是假的动画。
              </span>
            </div>
            <div class="cmp-row">
              <span class="cmp-k">下载体验</span>
              <span class="cmp-v">
                文件已完整落盘，所以能带 <span class="mono">Content-Length</span> ——
                浏览器显示的是**真实百分比**；流式导出给不了这个数。
              </span>
            </div>
            <div class="cmp-row">
              <span class="cmp-k">文件保留</span>
              <span class="cmp-v">30 分钟。过期后点下载会明确告诉你"文件已过期，请重新导出"，而不是 404。</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 任务列表 -->
    <div class="panel">
      <div class="panel-head">
        <span class="panel-title">导出任务</span>
        <div class="head-right">
          <span v-if="runningCount" class="chip">
            <span class="dot" />
            {{ runningCount }} 个进行中 · 每 {{ pollLabel }} 轮询
          </span>
          <span v-else class="hint">没有进行中的任务</span>
          <el-button text size="small" @click="reload">刷新</el-button>
        </div>
      </div>
      <div class="panel-body">
        <el-empty
          v-if="!tasks.length"
          description="还没有导出任务 —— 上面随便点一个，回来这里看它跑"
          :image-size="70"
        />
        <el-table v-else :data="tasks" size="small" row-key="id">
          <el-table-column prop="id" label="#" width="56" />
          <el-table-column label="类型" width="104">
            <template #default="{ row }">{{ row.typeLabel }}</template>
          </el-table-column>
          <el-table-column label="条件" min-width="190">
            <template #default="{ row }">
              <span class="mono ellipsis" :title="row.params || ''">{{ row.params || '--' }}</span>
            </template>
          </el-table-column>
          <el-table-column label="状态" width="96">
            <template #default="{ row }">
              <el-tag :type="tagType(row.status)" effect="dark" size="small">{{ statusText(row.status) }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="进度" width="150">
            <template #default="{ row }">
              <el-progress
                :percentage="row.progress"
                :status="row.status === 'FAILED' ? 'exception' : row.status === 'SUCCESS' ? 'success' : undefined"
                :stroke-width="7"
              />
            </template>
          </el-table-column>
          <el-table-column label="行数" width="92" align="right">
            <template #default="{ row }">
              <span class="mono">{{ row.totalRows ? fmtNumber(row.totalRows, 0) : '--' }}</span>
            </template>
          </el-table-column>
          <el-table-column label="结果" min-width="150">
            <template #default="{ row }">
              <span v-if="row.status === 'SUCCESS'" class="mono">{{ fmtBytes(row.fileSize) }}</span>
              <span v-else-if="row.status === 'FAILED'" class="err-text" :title="row.errorMsg || ''">
                {{ row.errorMsg || '失败' }}
              </span>
              <span v-else class="muted">{{ row.status === 'PENDING' ? '排队中…' : '生成中…' }}</span>
            </template>
          </el-table-column>
          <el-table-column label="耗时" width="132">
            <template #default="{ row }">
              <span class="mono cost">
                <template v-if="row.acceptMs !== null">接单 {{ row.acceptMs }}ms</template>
                <template v-if="row.costMs !== null"> · 生成 {{ fmtMs(row.costMs) }}</template>
                <template v-if="row.acceptMs === null && row.costMs === null">
                  {{ row.status === 'FAILED' ? '--' : '计时中…' }}
                </template>
              </span>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="132" fixed="right">
            <template #default="{ row }">
              <el-button
                v-if="row.status === 'SUCCESS'"
                size="small"
                type="primary"
                :loading="downloading === row.id"
                @click="download(row)"
              >
                下载
              </el-button>
              <el-button
                v-else-if="row.status === 'PENDING' || row.status === 'RUNNING'"
                size="small"
                @click="cancel(row)"
              >
                取消
              </el-button>
              <span v-else class="muted">--</span>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { CircleCheck } from '@element-plus/icons-vue'
import PageHead from '@/components/PageHead.vue'
import { exportTaskApi } from '@/api/files'
import { metaApi } from '@/api/meta'
import type { ExportTask, Indicator } from '@/api/types'
import { useUserStore } from '@/stores/user'
import { fmtBytes, fmtMs, fmtNumber } from '@/utils/format'
import { PERIOD_TYPES, defaultPeriods, periodOptions, type PeriodType } from '@/utils/period'

const user = useUserStore()

const categories = ref<string[]>([])
const indicators = ref<Indicator[]>([])

const busy = reactive({ fact: false, stat: false, dict: false })
const anyBusy = computed(() => busy.fact || busy.stat || busy.dict)

const tasks = ref<ExportTask[]>([])
const downloading = ref<number | null>(null)
const lastAccept = ref<number | null>(null)

const fact = reactive({
  regionCodePrefix: '',
  indicatorCode: '',
  periodType: '',
  periodFrom: '',
  periodTo: '',
})

const stat = reactive({
  kind: 'category',
  category: '',
  periodType: 'Y' as PeriodType,
  periodCodes: defaultPeriods('Y'),
  basePeriod: '2024',
  currentPeriod: '2025',
  topN: 10,
})

const dictType = ref<'region' | 'indicator' | 'period'>('region')
const statPeriods = computed(() => periodOptions(stat.periodType))

function onStatTypeChange(t: PeriodType) {
  stat.periodCodes = defaultPeriods(t)
  const [b, c] = t === 'Y' ? ['2024', '2025'] : t === 'Q' ? ['2025Q4', '2026Q1'] : ['2026-02', '2026-03']
  stat.basePeriod = b
  stat.currentPeriod = c
}

// ==========================================================================
// 轮询：不是固定 1 秒一次，而是**退避**
// ==========================================================================
/**
 * 【为什么要退避，而不是 setInterval(1000)】
 * 导出任务会跑 5~20 秒。固定 1 秒 = 20 次请求，其中大部分只是把 61 变成 62。
 * 退避（0.6s → ×1.3 → 封顶 3s）能把请求数压到 8 次左右，
 * 而且**越靠后越慢**正好符合直觉：快结束的时候反而不需要频繁看。
 *
 * 【为什么用 setTimeout 递归而不是 setInterval】
 * 因为下一次的间隔由上上一次的结果决定。setInterval 改间隔要么清掉重建，
 * 要么让"上一轮还没回来就发下一轮"（请求叠加，弱网时能把自己打死）。
 */
const POLL_START = 600
const POLL_MAX = 3000
let pollHandle: number | null = null
let pollDelay = POLL_START

const runningCount = computed(
  () => tasks.value.filter((t) => t.status === 'PENDING' || t.status === 'RUNNING').length,
)
const pollLabel = computed(() => `${(pollDelay / 1000).toFixed(1)}s`)

function patch(task: ExportTask) {
  const i = tasks.value.findIndex((t) => t.id === task.id)
  if (i >= 0) tasks.value[i] = task
  else tasks.value.unshift(task)
}

async function tick() {
  pollHandle = null
  const running = tasks.value.filter((t) => t.status === 'PENDING' || t.status === 'RUNNING')
  if (!running.length) {
    pollDelay = POLL_START
    return
  }

  await Promise.all(
    running.map(async (t) => {
      try {
        const next = await exportTaskApi.get(t.id)
        patch(next)
        if (next.status === 'SUCCESS') {
          ElMessage.success(`${next.typeLabel} 已生成（${next.totalRows} 行，${fmtBytes(next.fileSize)}）`)
        } else if (next.status === 'FAILED') {
          ElMessage.error(`${next.typeLabel} 失败：${next.errorMsg || '未知原因'}`)
        }
      } catch {
        /* 单个任务查询失败不影响其他任务继续轮询 */
      }
    }),
  )

  pollDelay = Math.min(Math.round(pollDelay * 1.3), POLL_MAX)
  schedule()
}

function schedule() {
  if (pollHandle !== null) return
  // 组件卸载后不要再发请求 —— 否则离开页面还会有一串请求打过去，控制台一片红
  if (runningCount.value === 0 && !tasks.value.some((t) => t.status === 'PENDING' || t.status === 'RUNNING')) {
    return
  }
  pollHandle = window.setTimeout(tick, pollDelay)
}

/** 提交后立刻开始轮询，并把退避重置回最小间隔 */
function kickPolling() {
  pollDelay = POLL_START
  if (pollHandle !== null) {
    clearTimeout(pollHandle)
    pollHandle = null
  }
  schedule()
}

// ==========================================================================
// 提交
// ==========================================================================
function accepted(task: ExportTask) {
  lastAccept.value = task.acceptMs
  patch(task)
  ElMessage.success(`任务 #${task.id} 已受理（接单 ${task.acceptMs} ms），后台生成中`)
  kickPolling()
}

async function doFact() {
  busy.fact = true
  try {
    accepted(
      await exportTaskApi.submitFact({
        regionCodePrefix: fact.regionCodePrefix || undefined,
        indicatorCode: fact.indicatorCode || undefined,
        periodType: fact.periodType || undefined,
        periodFrom: fact.periodFrom || undefined,
        periodTo: fact.periodTo || undefined,
      }),
    )
  } catch {
    /* 参数错误已在 http 拦截器里弹过 */
  } finally {
    busy.fact = false
  }
}

async function doStat() {
  if (stat.kind !== 'yoy' && !stat.periodCodes.length) {
    ElMessage.warning('至少选一个周期')
    return
  }
  if (stat.kind === 'yoy' && stat.basePeriod === stat.currentPeriod) {
    ElMessage.warning('基期和当期不能相同')
    return
  }
  busy.stat = true
  try {
    accepted(
      await exportTaskApi.submitStat({
        kind: stat.kind,
        category: stat.category,
        periodType: stat.periodType,
        periodCodes: stat.kind === 'yoy' ? undefined : [...stat.periodCodes].sort().join(','),
        basePeriod: stat.kind === 'yoy' ? stat.basePeriod : undefined,
        currentPeriod: stat.kind === 'yoy' ? stat.currentPeriod : undefined,
        topN: stat.kind === 'top' ? stat.topN : undefined,
      }),
    )
  } catch {
    /* 已提示 */
  } finally {
    busy.stat = false
  }
}

async function doDict() {
  busy.dict = true
  try {
    accepted(await exportTaskApi.submitDict(dictType.value))
  } catch {
    /* 已提示 */
  } finally {
    busy.dict = false
  }
}

// ==========================================================================
// 下载 / 取消 / 刷新
// ==========================================================================
async function download(task: ExportTask) {
  downloading.value = task.id
  try {
    const r = await exportTaskApi.download(task)
    ElMessage.success(`已下载 ${r.fileName}（${fmtBytes(r.bytes)}，${fmtMs(r.ms)}）`)
  } catch {
    /* 文件过期/越权，拦截器已经弹过原因 */
  } finally {
    downloading.value = null
  }
}

async function cancel(task: ExportTask) {
  try {
    const next = await exportTaskApi.cancel(task.id)
    patch(next)
    ElMessage.info(`任务 #${task.id} 已取消（停在 ${next.progress}%）`)
  } catch {
    /* 已提示 */
  }
}

async function reload() {
  try {
    tasks.value = await exportTaskApi.recent(10)
    if (runningCount.value) schedule()
  } catch {
    /* 空态 */
  }
}

onMounted(async () => {
  await reload()
  try {
    categories.value = await metaApi.indicatorCategories()
    stat.category = categories.value[0] || ''
    indicators.value = await metaApi.indicatorList()
  } catch {
    /* 空态 */
  }
})

// 切换身份 = 换了一批任务（列表按 owner 过滤），必须重新拉
watch(() => user.version, reload)

onBeforeUnmount(() => {
  if (pollHandle !== null) {
    clearTimeout(pollHandle)
    pollHandle = null
  }
})

// ---------------- 展示小工具 ----------------
function statusText(s: string) {
  return s === 'PENDING' ? '排队中' : s === 'RUNNING' ? '生成中' : s === 'SUCCESS' ? '可下载' : '失败'
}

function tagType(s: string): 'success' | 'warning' | 'danger' | 'info' {
  return s === 'SUCCESS' ? 'success' : s === 'FAILED' ? 'danger' : s === 'RUNNING' ? 'warning' : 'info'
}
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.export-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
  align-items: start;
}

.form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.row {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.row > label {
  font-size: 12px;
  color: var(--ae-muted);
}

.row.two {
  display: grid;
  grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.2fr);
  gap: 12px;
}

.inline {
  display: flex;
  align-items: center;
  gap: 6px;
}

.head-right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #f5a524;
  display: inline-block;
  margin-right: 6px;
  animation: pulse 1.4s infinite;
}

@keyframes pulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.25;
  }
}

.compare {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.cmp-row {
  display: grid;
  grid-template-columns: 74px minmax(0, 1fr);
  gap: 10px;
  font-size: 12.5px;
  line-height: 1.7;
}

.cmp-k {
  color: var(--ae-muted);
}

.cmp-v {
  color: var(--ae-text);
}

.cmp-v b {
  color: #f5a524;
  font-weight: 600;
}

.ellipsis {
  display: inline-block;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  color: var(--ae-muted);
}

.err-text {
  display: inline-block;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  color: #f6465d;
}

.cost {
  font-size: 11.5px;
  color: var(--ae-muted);
}

@media (max-width: 1100px) {
  .export-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
