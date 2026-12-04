<template>
  <div class="page">
    <PageHead
      title="数据导入"
      desc="Excel 异步导入的完整闭环：上传接单（约 56 ms）→ 线程池执行 → 前端轮询进度 → 错误明细落库可下载 → 失败批次可重试。同步导入留作对照，让你亲眼看到 5 秒和 56 毫秒的差别。"
    >
      <el-button :icon="Document" :loading="downloadingTpl" @click="downloadTemplate">下载导入模板</el-button>
    </PageHead>

    <div class="grid-2">
      <!-- 上传区 -->
      <div class="panel">
        <div class="panel-head">
          <span class="panel-title">① 选择文件</span>
          <span class="hint">上限 20 MB（后端 max-file-size 配的就是 20MB）</span>
        </div>
        <div class="panel-body">
          <el-upload
            drag
            :auto-upload="false"
            :show-file-list="false"
            accept=".xlsx,.xls"
            :on-change="onFileChange"
          >
            <el-icon :size="34" class="up-icon"><UploadFilled /></el-icon>
            <div class="up-text">把 Excel 拖到这里，或 <em>点击选择</em></div>
            <div class="hint">支持 .xlsx / .xls；表头需与模板一致</div>
          </el-upload>

          <div v-if="file" class="file-row">
            <el-icon><Document /></el-icon>
            <span class="file-name">{{ file.name }}</span>
            <span class="mono hint">{{ fmtBytes(file.size) }}</span>
            <el-button text size="small" @click="file = null">移除</el-button>
          </div>

          <div class="actions">
            <el-button type="primary" :loading="uploading" :disabled="!file" @click="doAsync">
              开始异步导入
            </el-button>
            <el-button :loading="syncing" :disabled="!file" @click="doSync">同步导入（对照）</el-button>
          </div>

          <p class="hint note">
            同步导入会把整个文件在请求线程里跑完，5 万行大约 5 秒，期间浏览器只能转圈；
            异步导入只负责"接单落库 + 丢线程池"，所以几十毫秒就返回 —— 任务成不成功去任务卡片里看。
          </p>
        </div>
      </div>

      <!-- 任务状态 -->
      <div class="panel">
        <div class="panel-head">
          <span class="panel-title">② 任务状态</span>
          <span v-if="polling" class="chip ok"><i class="dot"></i>轮询中 · 第 {{ pollCount }} 次</span>
        </div>
        <div class="panel-body">
          <el-empty v-if="!task" description="还没有提交任务" :image-size="72" />

          <template v-else>
            <div class="task-head">
              <div>
                <div class="task-id mono">taskId = {{ task.taskId }}</div>
                <div class="hint">{{ task.fileName || file?.name || '导入任务' }}</div>
              </div>
              <el-tag :type="statusMeta(task.status).type" effect="dark" size="large">
                {{ statusMeta(task.status).label }}
              </el-tag>
            </div>

            <el-progress
              :percentage="progress"
              :status="task.status === 'FAILED' ? 'exception' : task.status === 'SUCCESS' ? 'success' : undefined"
              :stroke-width="10"
              striped
              :striped-flow="polling"
            />

            <div class="mini-grid">
              <div class="mini"><span>总行数</span><b class="mono">{{ fmtNumber(task.totalRows, 0) }}</b></div>
              <div class="mini"><span>成功</span><b class="mono down">{{ fmtNumber(task.successRows, 0) }}</b></div>
              <div class="mini"><span>失败</span><b class="mono up">{{ fmtNumber(task.errorRows, 0) }}</b></div>
              <div class="mini"><span>后台耗时</span><b class="mono">{{ fmtMs(task.elapsedMs) }}</b></div>
            </div>

            <div v-if="task.retryCount" class="hint retry">
              已重试 {{ task.retryCount }} 次<template v-if="task.nextRetryTime">，下次退避时间 {{ task.nextRetryTime }}</template>
            </div>

            <div class="actions wrap">
              <el-button :icon="Refresh" size="small" @click="refreshOnce">刷新状态</el-button>
              <el-button
                :icon="RefreshRight"
                size="small"
                :disabled="!canRetry"
                @click="doRetry"
              >
                重试失败批次
              </el-button>
              <el-button :icon="Download" size="small" :disabled="!hasErrors" @click="downloadErrors('error')">
                错误行明细
              </el-button>
              <el-button :icon="Download" size="small" :disabled="!hasErrors" @click="downloadErrors('all')">
                全部行
              </el-button>
            </div>

            <p v-if="task.message" class="hint note">{{ task.message }}</p>
          </template>
        </div>
      </div>
    </div>

    <!-- 错误汇总 -->
    <div v-if="summary" class="panel">
      <div class="panel-head">
        <span class="panel-title">③ 错误汇总</span>
        <span class="hint">
          错误 {{ fmtNumber(summary.errorRows, 0) }} 行，落库 {{ fmtNumber(summary.recordedRows, 0) }} 行
          <template v-if="summary.truncated">（已截断：明细超过落库上限）</template>
        </span>
      </div>
      <div class="summary-grid">
        <BaseChart :option="pieOption" height="260px" :empty="!summary.byType?.length" empty-text="没有错误行" />
        <div class="type-table">
          <el-table :data="summary.byType" size="small" height="252">
            <el-table-column prop="errorTypeLabel" label="错误类型" min-width="120" />
            <el-table-column label="行数" align="right" width="90">
              <template #default="{ row }"><span class="mono">{{ fmtNumber(row.count, 0) }}</span></template>
            </el-table-column>
            <el-table-column label="占比" align="right" width="90">
              <template #default="{ row }"><span class="mono">{{ row.percent?.toFixed(2) }}%</span></template>
            </el-table-column>
            <el-table-column prop="errorType" label="编码" width="140">
              <template #default="{ row }"><span class="mono hint">{{ row.errorType }}</span></template>
            </el-table-column>
          </el-table>
        </div>
      </div>
    </div>

    <!-- 历史任务 -->
    <div v-if="history.length" class="panel">
      <div class="panel-head">
        <span class="panel-title">本机任务记录</span>
        <span class="hint">只存在浏览器 localStorage，换台机器就看不到</span>
      </div>
      <el-table :data="history" size="small">
        <el-table-column prop="taskId" label="taskId" width="110">
          <template #default="{ row }"><span class="mono">{{ row.taskId }}</span></template>
        </el-table-column>
        <el-table-column prop="fileName" label="文件名" min-width="200" show-overflow-tooltip />
        <el-table-column prop="at" label="提交时间" width="190">
          <template #default="{ row }"><span class="mono hint">{{ row.at }}</span></template>
        </el-table-column>
        <el-table-column label="操作" width="120" align="right">
          <template #default="{ row }">
            <el-button text type="primary" size="small" @click="openHistory(row.taskId)">查看</el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { EChartsOption } from 'echarts'
import { ElMessage } from 'element-plus'
import { Document, Download, Refresh, RefreshRight, UploadFilled } from '@element-plus/icons-vue'
import PageHead from '@/components/PageHead.vue'
import BaseChart from '@/components/BaseChart.vue'
import { importApi } from '@/api/files'
import type { ErrorSummary, ImportResult } from '@/api/types'
import { fmtBytes, fmtMs, fmtNumber, statusMeta } from '@/utils/format'
import { C, PALETTE, tooltip } from '@/utils/chart'

const MAX_UPLOAD = 20 * 1024 * 1024
const HISTORY_KEY = 'ae_import_history'

interface HistoryItem {
  taskId: number
  fileName: string
  at: string
}

const file = ref<File | null>(null)
const uploading = ref(false)
const syncing = ref(false)
const downloadingTpl = ref(false)
const task = ref<ImportResult | null>(null)
const summary = ref<ErrorSummary | null>(null)
const polling = ref(false)
const pollCount = ref(0)
const history = ref<HistoryItem[]>([])

let timer: number | null = null
let delayIndex = 0
/** 退避序列：一开始 0.8s 看一次，后面越拉越长，避免把一个 5 分钟的任务打成一万次请求 */
const DELAYS = [800, 1200, 1800, 2500, 3500, 5000]

const progress = computed(() => {
  const t = task.value
  if (!t || !t.totalRows) return t?.status === 'SUCCESS' ? 100 : 0
  const done = (t.successRows ?? 0) + (t.errorRows ?? 0)
  return Math.min(100, Math.round((done / t.totalRows) * 100))
})

const hasErrors = computed(() => (task.value?.errorRows ?? 0) > 0)
const canRetry = computed(() => {
  const s = task.value?.status
  return !!task.value?.taskId && (s === 'FAILED' || hasErrors.value) && !polling.value
})

function onFileChange(uploadFile: any) {
  const raw: File | undefined = uploadFile?.raw
  if (!raw) return
  if (raw.size > MAX_UPLOAD) {
    ElMessage.error(`文件 ${fmtBytes(raw.size)} 超过 20 MB 上限，后端会直接拒绝`)
    return
  }
  if (!/\.(xlsx|xls)$/i.test(raw.name)) {
    ElMessage.error('只支持 .xlsx / .xls')
    return
  }
  file.value = raw
}

function loadHistory() {
  try {
    history.value = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]')
  } catch {
    history.value = []
  }
}

function pushHistory(taskId: number | null, fileName: string) {
  if (!taskId) return
  const item: HistoryItem = { taskId, fileName, at: new Date().toLocaleString('zh-CN') }
  history.value = [item, ...history.value.filter((h) => h.taskId !== taskId)].slice(0, 10)
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history.value))
}

async function doAsync() {
  if (!file.value) return
  uploading.value = true
  summary.value = null
  try {
    const r = await importApi.asyncImport(file.value)
    task.value = { ...r, fileName: file.value.name } as ImportResult
    pushHistory(r.taskId, file.value.name)
    ElMessage.success(`已接单，接单耗时 ${r.elapsedMs ?? 0} ms；后台开始执行`)
    startPoll()
  } catch {
    /* 已提示 */
  } finally {
    uploading.value = false
  }
}

async function doSync() {
  if (!file.value) return
  syncing.value = true
  summary.value = null
  try {
    const r = await importApi.syncImport(file.value, 1)
    task.value = { ...r, fileName: file.value.name } as ImportResult
    pushHistory(r.taskId, file.value.name)
    ElMessage.success(`同步导入完成，耗时 ${fmtMs(r.elapsedMs)}`)
    if ((r.errorRows ?? 0) > 0 && r.taskId) await loadSummary(r.taskId)
  } catch {
    /* 已提示 */
  } finally {
    syncing.value = false
  }
}

function startPoll() {
  stopPoll()
  polling.value = true
  pollCount.value = 0
  delayIndex = 0
  schedule()
}

function schedule() {
  const delay = DELAYS[Math.min(delayIndex, DELAYS.length - 1)]
  delayIndex += 1
  timer = window.setTimeout(poll, delay)
}

function stopPoll() {
  if (timer) window.clearTimeout(timer)
  timer = null
  polling.value = false
}

async function poll() {
  const taskId = task.value?.taskId
  if (!taskId) return stopPoll()
  pollCount.value += 1

  try {
    const t = await importApi.task(taskId)
    task.value = { ...t, fileName: task.value?.fileName }
    if (t.status === 'SUCCESS' || t.status === 'FAILED') {
      stopPoll()
      if ((t.errorRows ?? 0) > 0) await loadSummary(taskId)
      return
    }
  } catch {
    /* 单次失败不终止，继续退避重试 */
  }
  schedule()
}

async function loadSummary(taskId: number) {
  try {
    summary.value = await importApi.errorSummary(taskId)
  } catch {
    summary.value = null
  }
}

async function refreshOnce() {
  const taskId = task.value?.taskId
  if (!taskId) return
  const t = await importApi.task(taskId)
  task.value = { ...t, fileName: task.value?.fileName }
  if ((t.errorRows ?? 0) > 0) await loadSummary(taskId)
}

async function doRetry() {
  const taskId = task.value?.taskId
  if (!taskId) return
  try {
    const r = await importApi.retry(taskId)
    ElMessage.success('已提交重试，失败批次会从断点继续')
    task.value = { ...r, fileName: task.value?.fileName }
    startPoll()
  } catch {
    /* 已提示 */
  }
}

async function downloadErrors(scope: 'error' | 'all') {
  const taskId = task.value?.taskId
  if (!taskId) return
  try {
    const r = await importApi.downloadErrors(taskId, scope)
    ElMessage.success(`已下载 ${r.fileName}（${fmtBytes(r.bytes)}）`)
  } catch {
    /* 已提示 */
  }
}

async function downloadTemplate() {
  downloadingTpl.value = true
  try {
    const r = await importApi.downloadTemplate()
    ElMessage.success(`已下载 ${r.fileName}（${fmtBytes(r.bytes)}）`)
  } catch {
    /* 已提示 */
  } finally {
    downloadingTpl.value = false
  }
}

async function openHistory(taskId: number) {
  try {
    const t = await importApi.task(taskId)
    task.value = { ...t, fileName: history.value.find((h) => h.taskId === taskId)?.fileName }
    if ((t.errorRows ?? 0) > 0) await loadSummary(taskId)
    else summary.value = null
    if (t.status === 'PENDING' || t.status === 'RUNNING') startPoll()
  } catch {
    /* 已提示 */
  }
}

onMounted(loadHistory)
onBeforeUnmount(stopPoll)

const pieOption = computed<EChartsOption>(() => {
  const data = (summary.value?.byType || []).map((t, i) => ({
    name: t.errorTypeLabel || t.errorType,
    value: t.count,
    itemStyle: { color: PALETTE[i % PALETTE.length] },
  }))

  return {
    tooltip: { ...tooltip(), trigger: 'item', formatter: '{b}<br/>{c} 行（{d}%）' },
    legend: {
      bottom: 0,
      icon: 'circle',
      itemWidth: 8,
      itemHeight: 8,
      textStyle: { color: C.muted, fontSize: 11 },
    },
    series: [
      {
        type: 'pie',
        radius: ['42%', '66%'],
        center: ['50%', '44%'],
        itemStyle: { borderColor: '#0f1727', borderWidth: 2 },
        label: { color: C.text, fontSize: 11, formatter: '{b}\n{d}%' },
        labelLine: { length: 8, length2: 8, lineStyle: { color: C.grid } },
        data,
      },
    ],
  }
})
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.grid-2 {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 14px;
  align-items: start;
}

.up-icon {
  color: var(--ae-brand);
}

.up-text {
  font-size: 13px;
  color: var(--ae-text-2);
  margin: 6px 0 4px;
}

.up-text em {
  color: var(--ae-brand);
  font-style: normal;
}

:deep(.el-upload-dragger) {
  background: rgba(10, 16, 28, 0.5);
  border: 1px dashed var(--ae-border-strong);
  border-radius: 10px;
  padding: 22px 12px;
}

:deep(.el-upload-dragger:hover) {
  border-color: var(--ae-brand);
}

.file-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
  padding: 8px 12px;
  border-radius: 8px;
  background: rgba(23, 35, 58, 0.7);
  border: 1px solid var(--ae-border);
}

.file-name {
  flex: 1;
  font-size: 13px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.actions {
  display: flex;
  gap: 8px;
  margin-top: 14px;
}

.actions.wrap {
  flex-wrap: wrap;
  margin-top: 12px;
}

.note {
  margin: 12px 0 0;
}

.task-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}

.task-id {
  font-size: 13px;
  font-weight: 600;
}

.mini-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  margin-top: 14px;
}

.mini {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 12px;
  border-radius: 8px;
  background: rgba(23, 35, 58, 0.55);
  border: 1px solid var(--ae-border);
}

.mini span {
  font-size: 11px;
  color: var(--ae-muted);
}

.mini b {
  font-size: 15px;
}

.retry {
  margin-top: 10px;
}

.summary-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr);
  gap: 14px;
  padding: 16px 18px;
}

.type-table {
  min-width: 0;
}

@media (max-width: 1100px) {
  .grid-2,
  .summary-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .mini-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
