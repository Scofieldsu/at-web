<template>
  <a-drawer
    :open="visible"
    title="配置预览"
    width="600"
    :footer="null"
    @close="$emit('close')"
  >
    <a-alert
      class="mb-3"
      type="info"
      show-icon
      message="当前生效的完整配置（JSON 格式）"
    />

    <a-tabs v-model:activeKey="activeTab" size="small">
      <a-tab-pane key="pretty" tab="格式化">
        <div class="json-viewer">
          <pre>{{ prettyJson }}</pre>
        </div>
      </a-tab-pane>
      <a-tab-pane key="compact" tab="压缩">
        <div class="json-viewer">
          <pre>{{ compactJson }}</pre>
        </div>
      </a-tab-pane>
    </a-tabs>

    <div class="actions">
      <a-button size="small" @click="copyJson">
        <template #icon><CopyOutlined /></template>
        复制到剪贴板
      </a-button>
      <a-button size="small" type="primary" @click="downloadJson">
        <template #icon><DownloadOutlined /></template>
        下载 JSON
      </a-button>
    </div>
  </a-drawer>
</template>

<script lang="ts" setup>
  import { computed, ref } from 'vue';
  import { message } from 'ant-design-vue';
  import { CopyOutlined, DownloadOutlined } from '@ant-design/icons-vue';
  import { loadSection } from '../lib/storage';

  defineOptions({ name: 'ConfigPreview' });

  defineProps<{
    visible: boolean;
  }>();

  // close is emitted by child @close — referenced via template $emit('close')

  const activeTab = ref('pretty');

  const allConfig = computed(() => {
    return {
      devices: loadSection('devices'),
      trigger: loadSection('trigger'),
      notify: loadSection('notify'),
      publish: loadSection('publish'),
    };
  });

  const prettyJson = computed(() => JSON.stringify(allConfig.value, null, 2));
  const compactJson = computed(() => JSON.stringify(allConfig.value));

  async function copyJson() {
    try {
      await navigator.clipboard.writeText(prettyJson.value);
      message.success('已复制到剪贴板');
    } catch (e) {
      message.error('复制失败');
    }
  }

  function downloadJson() {
    const blob = new Blob([prettyJson.value], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `at-web-config-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    message.success('配置已下载');
  }
</script>

<style lang="less" scoped>
  .json-viewer {
    max-height: calc(100vh - 280px);
    overflow: auto;
    padding: 12px;
    background: var(--bg-card-alt);
    border: 1px solid var(--border-color);
    border-radius: 4px;

    pre {
      margin: 0;
      font-family: 'Consolas', 'Monaco', monospace;
      font-size: 12px;
      line-height: 1.5;
      white-space: pre-wrap;
      word-break: break-all;
    }
  }

  .actions {
    display: flex;
    gap: 8px;
    margin-top: 16px;
  }
</style>
