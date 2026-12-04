<template>
  <div class="stat-card panel">
    <div class="stat-top">
      <span class="stat-label">
        <el-icon v-if="icon" :size="14"><component :is="icon" /></el-icon>
        {{ label }}
      </span>
      <span v-if="ms !== undefined && ms !== null" class="chip mini mono">{{ ms }} ms</span>
    </div>

    <div class="stat-value mono" :class="{ small: smallValue }">
      {{ value }}
      <small v-if="unit">{{ unit }}</small>
    </div>

    <div class="stat-foot">
      <slot name="foot">{{ hint }}</slot>
    </div>
  </div>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    label: string
    value: string | number
    unit?: string
    hint?: string
    /** 本次请求的真实耗时，来自 getTimed()，不是写死的文案 */
    ms?: number | null
    icon?: string
    /** 值是长文本（比如区域名）时用：缩小字号、允许省略 */
    smallValue?: boolean
  }>(),
  { unit: '', hint: '', ms: null, icon: '', smallValue: false },
)
</script>

<style scoped>
.stat-card {
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-height: 118px;
  position: relative;
  overflow: hidden;
}

/* 顶部一道细光，纯装饰，让卡片在深色背景上有"边缘感" */
.stat-card::after {
  content: '';
  position: absolute;
  inset: 0 0 auto 0;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(61, 139, 253, 0.65), transparent);
}

.stat-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.stat-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--ae-muted);
  letter-spacing: 0.3px;
}

.chip.mini {
  height: 20px;
  padding: 0 8px;
  font-size: 11px;
}

.stat-value {
  font-size: 26px;
  font-weight: 600;
  line-height: 1.15;
  letter-spacing: -0.5px;
}

.stat-value small {
  font-size: 12px;
  font-weight: 400;
  color: var(--ae-muted);
  margin-left: 4px;
  letter-spacing: 0;
}

.stat-value.small {
  font-size: 18px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  letter-spacing: 0;
}

.stat-foot {
  font-size: 12px;
  color: var(--ae-muted);
  line-height: 1.5;
}
</style>
