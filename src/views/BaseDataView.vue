<template>
  <div class="page">
    <PageHead
      title="基础数据"
      desc="四张维表 + 一张事实表。区域和指标就是事实表的两条外键 —— 事实表里只存编码，名称一律靠维表解释，这样改一次名字全站生效。"
    >
      <el-button :icon="Refresh" :loading="loading" @click="reload">刷新</el-button>
    </PageHead>

    <div class="panel">
      <div class="panel-head">
        <el-radio-group v-model="tab">
          <el-radio-button value="region">区域维表</el-radio-button>
          <el-radio-button value="indicator">指标字典</el-radio-button>
        </el-radio-group>
        <span class="hint">表结构见 sql/schema.sql</span>
      </div>

      <!-- 区域 -->
      <div v-show="tab === 'region'" class="panel-body">
        <div class="toolbar bar">
          <div class="field">
            <label>层级</label>
            <el-select v-model="level" clearable placeholder="全部" style="width: 110px" @change="search">
              <el-option label="省" :value="1" />
              <el-option label="市" :value="2" />
              <el-option label="区县" :value="3" />
            </el-select>
          </div>
          <div class="field">
            <label>关键字</label>
            <el-input
              v-model="keyword"
              placeholder="区域编码或名称"
              clearable
              style="width: 220px"
              @keyup.enter="search"
              @clear="search"
            />
          </div>
          <el-button type="primary" plain @click="search">查询</el-button>
          <el-button type="primary" :icon="Plus" @click="openCreate">新增区域</el-button>
          <span class="chip push">共 {{ regionTotal }} 条</span>
        </div>

        <el-table :data="regions" v-loading="loading" height="470" stripe>
          <el-table-column prop="id" label="ID" width="90">
            <template #default="{ row }"><span class="mono">{{ row.id }}</span></template>
          </el-table-column>
          <el-table-column prop="regionCode" label="区域编码" width="130">
            <template #default="{ row }"><span class="mono">{{ row.regionCode }}</span></template>
          </el-table-column>
          <el-table-column prop="regionName" label="区域名称" min-width="180" show-overflow-tooltip />
          <el-table-column prop="parentCode" label="上级编码" width="130">
            <template #default="{ row }">
              <span class="mono">{{ row.parentCode || '—' }}</span>
            </template>
          </el-table-column>
          <el-table-column label="层级" width="100" align="center">
            <template #default="{ row }">
              <el-tag size="small" effect="plain" :type="row.regionLevel === 1 ? 'danger' : row.regionLevel === 2 ? 'warning' : 'info'">
                {{ levelLabel(row.regionLevel) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="sort" label="排序" width="80" align="center" />
          <el-table-column label="操作" width="140" align="right">
            <template #default="{ row }">
              <el-button text type="primary" size="small" @click="openEdit(row)">编辑</el-button>
              <el-button text type="danger" size="small" @click="remove(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>

        <div class="pager">
          <el-pagination
            v-model:current-page="pageNum"
            :page-size="pageSize"
            :total="regionTotal"
            layout="total, prev, pager, next"
            background
            @current-change="loadRegions"
          />
        </div>
      </div>

      <!-- 指标 -->
      <div v-show="tab === 'indicator'" class="panel-body">
        <div class="toolbar bar">
          <div class="field">
            <label>分类</label>
            <el-select v-model="indicatorCategory" clearable placeholder="全部" style="width: 160px">
              <el-option v-for="c in categories" :key="c" :label="c" :value="c" />
            </el-select>
          </div>
          <span class="chip push">{{ filteredIndicators.length }} 个指标</span>
        </div>

        <el-table :data="filteredIndicators" v-loading="loading" height="470" stripe>
          <el-table-column prop="indicatorCode" label="指标编码" width="140">
            <template #default="{ row }"><span class="mono">{{ row.indicatorCode }}</span></template>
          </el-table-column>
          <el-table-column prop="indicatorName" label="指标名称" min-width="200" show-overflow-tooltip />
          <el-table-column prop="category" label="分类" width="120" />
          <el-table-column prop="unit" label="单位" width="100" />
          <el-table-column label="类型" width="120" align="center">
            <template #default="{ row }">
              <el-tag size="small" :type="row.valueType === 1 ? 'success' : 'info'" effect="plain">
                {{ row.valueType === 1 ? '叶子（存数据）' : '汇总节点' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="parentCode" label="上级" width="120">
            <template #default="{ row }"><span class="mono">{{ row.parentCode || '—' }}</span></template>
          </el-table-column>
        </el-table>

        <p class="hint note">
          事实表只存 <b>叶子指标</b> 的数据。18 个指标里 6 个是汇总节点，它们的值由叶子指标实时算出来，
          不落库 —— 这是 489,600 = 150 × 12 × 272 里那个"12"的由来。
        </p>
      </div>
    </div>

    <!-- 新增/编辑弹窗 -->
    <el-dialog v-model="dialog" :title="form.id ? '编辑区域' : '新增区域'" width="480px" destroy-on-close>
      <el-form :model="form" :rules="rules" ref="formRef" label-width="96px">
        <el-form-item label="区域编码" prop="regionCode">
          <el-input v-model="form.regionCode" placeholder="GB/T 2260 编码，如 430102" :disabled="!!form.id" />
        </el-form-item>
        <el-form-item label="区域名称" prop="regionName">
          <el-input v-model="form.regionName" placeholder="如 芙蓉区" />
        </el-form-item>
        <el-form-item label="上级编码" prop="parentCode">
          <el-input v-model="form.parentCode" placeholder="省级留空，如 4301" />
        </el-form-item>
        <el-form-item label="层级" prop="regionLevel">
          <el-radio-group v-model="form.regionLevel">
            <el-radio-button :value="1">省</el-radio-button>
            <el-radio-button :value="2">市</el-radio-button>
            <el-radio-button :value="3">区县</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="排序" prop="sort">
          <el-input-number v-model="form.sort" :min="0" :max="99999" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialog = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="save">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import { Plus, Refresh } from '@element-plus/icons-vue'
import PageHead from '@/components/PageHead.vue'
import { metaApi, type RegionSaveReq } from '@/api/meta'
import type { Indicator, Region } from '@/api/types'
import { levelLabel } from '@/utils/format'

const tab = ref<'region' | 'indicator'>('region')
const loading = ref(false)
const saving = ref(false)

const regions = ref<Region[]>([])
const regionTotal = ref(0)
const pageNum = ref(1)
const pageSize = ref(20)
const level = ref<number | undefined>(undefined)
const keyword = ref('')

const indicators = ref<Indicator[]>([])
const categories = ref<string[]>([])
const indicatorCategory = ref<string>('')

const dialog = ref(false)
const formRef = ref<FormInstance>()

const form = reactive<RegionSaveReq & { id?: number }>({
  id: undefined,
  regionCode: '',
  regionName: '',
  parentCode: '',
  regionLevel: 3,
  sort: 0,
})

const rules: FormRules = {
  regionCode: [
    { required: true, message: '区域编码不能为空', trigger: 'blur' },
    { pattern: /^[0-9A-Za-z]+$/, message: '只能是数字或字母', trigger: 'blur' },
    { max: 32, message: '长度不超过 32 位', trigger: 'blur' },
  ],
  regionName: [
    { required: true, message: '区域名称不能为空', trigger: 'blur' },
    { max: 64, message: '长度不超过 64 位', trigger: 'blur' },
  ],
  regionLevel: [{ required: true, message: '层级不能为空', trigger: 'change' }],
}

const filteredIndicators = computed(() =>
  indicatorCategory.value
    ? indicators.value.filter((i) => i.category === indicatorCategory.value)
    : indicators.value,
)

async function loadRegions() {
  loading.value = true
  try {
    const r = await metaApi.regionPage(pageNum.value, pageSize.value, keyword.value || undefined)
    regions.value = r.records || []
    regionTotal.value = Number(r.total) || 0
  } catch {
    regions.value = []
  } finally {
    loading.value = false
  }
}

function search() {
  pageNum.value = 1
  loadRegions()
}

async function reload() {
  if (tab.value === 'region') await loadRegions()
  else await loadIndicators()
}

async function loadIndicators() {
  loading.value = true
  try {
    indicators.value = await metaApi.indicatorList()
  } catch {
    indicators.value = []
  } finally {
    loading.value = false
  }
}

function openCreate() {
  Object.assign(form, {
    id: undefined,
    regionCode: '',
    regionName: '',
    parentCode: '',
    regionLevel: 3,
    sort: 0,
  })
  dialog.value = true
}

function openEdit(row: Region) {
  Object.assign(form, {
    id: row.id,
    regionCode: row.regionCode,
    regionName: row.regionName,
    parentCode: row.parentCode || '',
    regionLevel: row.regionLevel,
    sort: row.sort,
  })
  dialog.value = true
}

async function save() {
  if (!formRef.value) return
  const ok = await formRef.value.validate().catch(() => false)
  if (!ok) return

  saving.value = true
  try {
    const body: RegionSaveReq = {
      id: form.id,
      regionCode: form.regionCode.trim(),
      regionName: form.regionName.trim(),
      parentCode: form.parentCode?.trim() || null,
      regionLevel: form.regionLevel,
      sort: form.sort,
    }
    if (form.id) {
      await metaApi.updateRegion(body)
      ElMessage.success('已保存')
    } else {
      await metaApi.createRegion(body)
      ElMessage.success('已新增')
    }
    dialog.value = false
    await loadRegions()
  } catch {
    /* 已提示 */
  } finally {
    saving.value = false
  }
}

async function remove(row: Region) {
  try {
    await ElMessageBox.confirm(
      `确定删除区域「${row.regionName}」（${row.regionCode}）吗？这会同时清掉该区域相关的统计缓存。`,
      '删除确认',
      { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' },
    )
  } catch {
    return
  }
  try {
    await metaApi.deleteRegion(row.id)
    ElMessage.success('已删除')
    await loadRegions()
  } catch {
    /* 已提示 */
  }
}

onMounted(async () => {
  await Promise.all([loadRegions(), loadIndicators()])
  try {
    categories.value = await metaApi.indicatorCategories()
  } catch {
    /* 忽略 */
  }
})
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.bar {
  margin-bottom: 12px;
}

.field.push,
.chip.push {
  margin-left: auto;
}

.pager {
  display: flex;
  justify-content: flex-end;
  padding-top: 12px;
}

.note {
  margin: 12px 0 0;
}
</style>
