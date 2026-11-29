<template>
  <div class="page config-page">
    <a-alert type="info" show-icon class="cfg-tip">
      <template #message>
        日常改设备、触发执行、通知和发布，用「<router-link to="/regression/index"
          >自动化回归</router-link
        >」。这里编辑配置文件原文：仓库默认在 config/，修改保存到本机 var/config/（不进
        Git，拉代码不冲突）。端口、代理等改动重启服务后生效。
      </template>
      <template #action>
        <RestartServiceButton :unsaved="editorDirty" />
      </template>
    </a-alert>
    <ConfigEditor @dirty-change="onDirtyChange" />
  </div>
</template>

<script lang="ts" setup>
  import { ref } from 'vue';
  import ConfigEditor from '@/components/platform/ConfigEditor.vue';
  import RestartServiceButton from '@/views/platform/components/RestartServiceButton.vue';

  defineOptions({ name: 'Config' });

  const editorDirty = ref(false);
  const onDirtyChange = (dirty: boolean) => (editorDirty.value = dirty);
</script>

<style scoped>
  .config-page {
    height: calc(100vh - 92px);
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .cfg-tip {
    flex: none;
    align-items: center;
  }

  .cfg-tip :deep(.ant-alert-action) {
    margin-inline-start: 16px;
  }

  .config-page :deep(.cfg) {
    flex: 1;
    min-height: 0;
  }
</style>
