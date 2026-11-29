<template>
  <a-auto-complete
    v-if="field === 'version'"
    :value="value"
    :options="versionOptions"
    :filter-option="false"
    :placeholder="ph"
    class="plan-input"
    @update:value="onInput"
    @dropdown-visible-change="(open: boolean) => open && opts.ensureVersions(platform)"
  >
    <template #notFoundContent>
      <span v-if="opts.versionsLoading[platform]">加载中...</span>
      <span v-else>无可用版本，可直接输入</span>
    </template>
  </a-auto-complete>
  <a-select
    v-else-if="field === 'install_type'"
    :value="value || undefined"
    :placeholder="ph"
    class="plan-input"
    @update:value="onInput"
  >
    <a-select-option value="main">main</a-select-option>
    <a-select-option value="full">full</a-select-option>
  </a-select>
  <a-input v-else-if="field === 'download_url'" :value="value" allow-clear :placeholder="ph" class="plan-input" @update:value="onInput" />
  <MachineSelect v-else-if="field === 'target_machine'" :value="value" :placeholder="ph" class="plan-input" @update:value="onInput" />
  <a-select
    v-else
    :value="value || undefined"
    show-search
    allow-clear
    :placeholder="ph"
    :options="selectOptions"
    class="plan-input"
    @update:value="onInput"
  />
</template>

<script lang="ts" setup>
  import { computed } from 'vue';
  import MachineSelect from './MachineSelect.vue';
  import { PLAN_FIELDS } from './planParams';
  import type { PlanFieldKey, PlanOptions } from './planParams';

  const props = defineProps<{
    field: PlanFieldKey;
    platform: string;
    value?: string;
    /** agent 的候选随店铺变化 */
    shop?: string;
    opts: PlanOptions;
    placeholder?: string;
  }>();
  const emit = defineEmits<{ 'update:value': [value: string] }>();

  const ph = computed(() => props.placeholder ?? PLAN_FIELDS.find((f) => f.key === props.field)?.placeholder);

  const versionOptions = computed(() => (props.opts.versions[props.platform] || []).map((v) => ({ value: v })));

  const selectOptions = computed(() => {
    const list =
      props.field === 'shop' ? props.opts.shopList(props.platform) : props.opts.agentList(props.platform, props.shop);
    return list.map((v) => ({ label: v, value: v }));
  });

  function onInput(v: unknown) {
    emit('update:value', v === undefined || v === null ? '' : String(v));
  }
</script>

<style scoped>
  .plan-input {
    width: 100%;
  }

  /* 全局 input 有 min-width: 240px，矩阵单元格里会被撑出去 */
  .plan-input :deep(input) {
    min-width: 0;
  }
</style>
