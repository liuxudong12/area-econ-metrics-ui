<template>
  <div class="page-head">
    <div class="titles">
      <h2>{{ title }}</h2>
      <p class="hint">{{ desc }}</p>
    </div>
    <div class="actions">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{ title: string; desc?: string }>()
</script>

<style scoped>
.page-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
  flex-wrap: wrap;
}

h2 {
  margin: 0;
  font-size: 19px;
  font-weight: 600;
  letter-spacing: 0.3px;
}

.hint {
  margin: 6px 0 0;
  max-width: 760px;
}

.actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
</style>
