<template>
  <div class="settings-toolbar">
    <div class="toolbar-left">
      <slot />
    </div>

    <div class="toolbar-right">
      <a-tag :color="permissionTag.color">{{ permissionTag.label }}</a-tag>

      <a-tooltip v-if="isReadOnly" title="当前账号为只读权限，无法修改配置">
        <a-tag color="orange">只读模式</a-tag>
      </a-tooltip>

      <a-button size="small" @click="$emit('preview')">
        <template #icon><EyeOutlined /></template>
        预览
      </a-button>

      <a-button size="small" @click="handleExport">
        <template #icon><DownloadOutlined /></template>
        导出配置
      </a-button>

      <a-upload
        v-if="canImport"
        accept=".json"
        :before-upload="handleImport"
        :show-upload-list="false"
      >
        <a-button size="small" :loading="importing">
          <template #icon><UploadOutlined /></template>
          导入配置
        </a-button>
      </a-upload>

      <a-dropdown v-if="canEdit">
        <a-button size="small">
          <template #icon><AppstoreOutlined /></template>
          加载模板
          <DownOutlined style="font-size: 11px; margin-left: 2px" />
        </a-button>
        <template #overlay>
          <a-menu @click="handleTemplate">
            <a-menu-item v-for="t in templates" :key="t.id">
              <div class="template-item">
                <span class="template-name">{{ t.name }}</span>
                <span class="template-desc">{{ t.description }}</span>
              </div>
            </a-menu-item>
          </a-menu>
        </template>
      </a-dropdown>
    </div>
  </div>
</template>

<script lang="ts" setup>
  import { ref } from 'vue';
  import { message, Modal } from 'ant-design-vue';
  import {
    AppstoreOutlined,
    DownloadOutlined,
    DownOutlined,
    EyeOutlined,
    UploadOutlined,
  } from '@ant-design/icons-vue';
  import { exportAll, importAll } from '../lib/storage';
  import { TEMPLATES, applyTemplate } from '../lib/templates';
  import { useSettingsPermission } from '../lib/permissions';

  defineOptions({ name: 'SettingsToolbar' });

  const emit = defineEmits<{
    preview: [];
    templateApplied: [];
    imported: [];
  }>();

  const { canEdit, canImport, permissionTag, isReadOnly } = useSettingsPermission();
  const importing = ref(false);
  const templates = TEMPLATES;

  function handleExport() {
    exportAll();
    message.success('配置已导出为 JSON 文件');
  }

  async function handleImport(file: File): Promise<boolean> {
    importing.value = true;
    try {
      const result = await importAll(file);
      if (result.success) {
        message.success(`${result.message}，请刷新页面生效`);
        emit('imported');
      } else {
        message.error(result.message);
      }
    } finally {
      importing.value = false;
    }
    return false; // 阻止默认上传行为
  }

  function handleTemplate({ key }: { key: string }) {
    const tmpl = TEMPLATES.find((t) => t.id === key);
    if (!tmpl) return;

    Modal.confirm({
      title: `加载模板「${tmpl.name}」`,
      content: `${tmpl.description}。将覆盖所有未保存的配置，确定继续？`,
      okText: '加载',
      cancelText: '取消',
      onOk() {
        applyTemplate(key);
        message.success(`已加载模板「${tmpl.name}」，请刷新页面查看`);
        emit('templateApplied');
      },
    });
  }
</script>

<style lang="less" scoped>
  .settings-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 16px;
    padding: 10px 16px;
    background: var(--vben-bg-elevated, #fafafa);
    border: 1px solid var(--vben-border, #e5e5e5);
    border-radius: 4px;

    .toolbar-left {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 14px;
      font-weight: 600;
      color: var(--vben-text-primary);
    }

    .toolbar-right {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .template-item {
      display: flex;
      flex-direction: column;
      gap: 2px;

      .template-name {
        font-weight: 500;
        font-size: 13px;
      }

      .template-desc {
        font-size: 11px;
        color: var(--vben-text-tertiary);
      }
    }
  }
</style>
