<template>
  <a-alert
    v-if="hasErrors"
    type="error"
    class="validation-summary"
    closable
    @close="$emit('close')"
  >
    <template #message>
      <div class="summary-title">
        <WarningOutlined />
        配置验证失败，发现 {{ totalErrors }} 个问题
      </div>
    </template>
    <template #description>
      <div class="error-list">
        <div v-for="(sectionErrors, section) in errors" :key="section" class="error-section">
          <div class="section-name">{{ sectionLabels[section] || section }}：</div>
          <ul>
            <li v-for="(err, idx) in sectionErrors" :key="idx">
              <strong>{{ err.field }}</strong>: {{ err.message }}
            </li>
          </ul>
        </div>
      </div>
    </template>
  </a-alert>
</template>

<script lang="ts" setup>
  import { computed } from 'vue';
  import { WarningOutlined } from '@ant-design/icons-vue';
  import type { ValidationError } from '../lib/validators';

  defineOptions({ name: 'ValidationSummary' });

  const props = defineProps<{
    errors: Record<string, ValidationError[]>;
  }>();

  defineEmits<{
    close: [];
  }>();

  const sectionLabels: Record<string, string> = {
    devices: '基础设备',
    trigger: '触发与执行',
    notify: '通知设置',
    publish: '发布配置',
  };

  const hasErrors = computed(() => Object.keys(props.errors).length > 0);

  const totalErrors = computed(() => {
    return Object.values(props.errors).reduce((sum, arr) => sum + arr.length, 0);
  });
</script>

<style lang="less" scoped>
  .validation-summary {
    margin-bottom: 16px;

    .summary-title {
      display: flex;
      align-items: center;
      gap: 6px;
      font-weight: 600;
    }

    .error-list {
      margin-top: 8px;
    }

    .error-section {
      margin-bottom: 12px;

      &:last-child {
        margin-bottom: 0;
      }
    }

    .section-name {
      font-weight: 600;
      margin-bottom: 4px;
      color: var(--vben-text-primary);
    }

    ul {
      margin: 0;
      padding-left: 20px;

      li {
        margin: 4px 0;
        font-size: 13px;

        strong {
          color: var(--vben-error);
        }
      }
    }
  }
</style>
