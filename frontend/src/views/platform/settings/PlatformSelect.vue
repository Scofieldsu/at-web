<template>
  <a-select :value="value" size="small" class="pf-select" @update:value="(v: unknown) => emit('update:value', v as T)">
    <a-select-option v-if="showAll" :value="allValue"><span class="pf-tag pf-all">全部平台</span></a-select-option>
    <a-select-option v-for="p in options" :key="p" :value="p">
      <span class="pf-tag" :class="`pf-${p}`">{{ platformName(p) }}</span>
    </a-select-option>
  </a-select>
</template>

<script lang="ts" setup generic="T extends string">
  import { computed } from 'vue';
  import { PLATFORMS, platformName } from './common';

  const props = withDefaults(
    defineProps<{ value: T; allValue?: string; showAll?: boolean; platforms?: readonly string[] }>(),
    { allValue: 'all', showAll: true, platforms: undefined },
  );
  const emit = defineEmits<{ 'update:value': [value: T] }>();

  const options = computed(() => props.platforms || PLATFORMS);
</script>

<style lang="less" scoped>
  @import './layout.less';

  .pf-select {
    width: 128px;

    /* 全局 input 有 min-width: 240px，会把隐藏的搜索框撑出去 */
    :deep(input) {
      min-width: 0;
    }
  }
</style>
