<template>
  <a-collapse v-model:activeKey="activeKeys" :bordered="false" class="help-panel">
    <a-collapse-panel key="help">
      <template #header>
        <span class="help-header">
          <QuestionCircleOutlined />
          {{ title }}
        </span>
      </template>
      <div class="help-content">
        <slot />
      </div>
    </a-collapse-panel>
  </a-collapse>
</template>

<script lang="ts" setup>
  import { ref } from 'vue';
  import { QuestionCircleOutlined } from '@ant-design/icons-vue';

  defineOptions({ name: 'HelpPanel' });

  defineProps<{
    title?: string;
  }>();

  const activeKeys = ref<string[]>([]);
</script>

<style lang="less" scoped>
  .help-panel {
    margin-bottom: 16px;
    background: rgba(0, 144, 255, 0.04);
    border-radius: 4px;

    :deep(.ant-collapse-item) {
      border: none;
    }

    :deep(.ant-collapse-header) {
      padding: 8px 12px !important;
      color: var(--vben-info) !important;
      font-size: 13px;
      font-weight: 500;
    }

    :deep(.ant-collapse-content) {
      border-top: 1px solid rgba(0, 144, 255, 0.12);
    }

    :deep(.ant-collapse-content-box) {
      padding: 12px;
    }

    .help-header {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .help-content {
      font-size: 13px;
      line-height: 1.6;
      color: var(--vben-text-secondary);

      :deep(ul) {
        margin: 8px 0;
        padding-left: 20px;

        li {
          margin: 4px 0;
        }
      }

      :deep(code) {
        padding: 2px 6px;
        background: rgba(0, 0, 0, 0.06);
        border-radius: 2px;
        font-family: 'Consolas', monospace;
        font-size: 12px;
      }

      :deep(strong) {
        color: var(--vben-text-primary);
      }
    }
  }
</style>
