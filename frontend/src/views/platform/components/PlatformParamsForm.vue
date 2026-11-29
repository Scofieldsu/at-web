<template>
  <div class="plan-params-form">
    <a-form-item v-for="f in shownFields" :key="f.key" :label="f.label">
      <PlanFieldInput
        :field="f.key"
        :platform="platform"
        :value="value?.[f.key] ?? ''"
        :shop="value?.shop"
        :opts="opts"
        @update:value="(v: string) => update(f.key, v)"
      />
    </a-form-item>
  </div>
</template>

<script lang="ts" setup>
  import { computed, onMounted } from 'vue';
  import PlanFieldInput from './PlanFieldInput.vue';
  import { PLAN_FIELDS, usePlanOptions } from './planParams';
  import type { PlanFieldKey } from './planParams';

  /**
   * 单个平台的测试参数表单项（放在调用方的 a-form 里，沿用调用方的 label 宽度和布局）。
   * 字段和控件与「测试参数」页矩阵一致；fields 只渲染其中一部分。
   */
  const props = defineProps<{
    platform: string;
    value?: Record<string, any>;
    fields?: PlanFieldKey[];
  }>();
  const emit = defineEmits<{ 'update:value': [value: Record<string, any>] }>();

  const opts = usePlanOptions();

  const shownFields = computed(() =>
    props.fields ? PLAN_FIELDS.filter((f) => props.fields!.includes(f.key)) : PLAN_FIELDS,
  );

  function update(key: PlanFieldKey, v: string) {
    const next: Record<string, any> = { ...(props.value || {}), [key]: v };
    // 换店铺后原 Agent 不在新店铺候选里就清空；没有店铺配置时不动
    if (key === 'shop' && next.agent && opts.hasShopOptions(props.platform)) {
      if (!opts.agentList(props.platform, v).includes(next.agent)) next.agent = '';
    }
    emit('update:value', next);
  }

  onMounted(opts.loadOptions);
</script>
