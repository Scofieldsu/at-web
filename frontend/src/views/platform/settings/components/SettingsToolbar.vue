<template>
  <div class="settings-toolbar">
    <a-tag :color="permissionTag.color" class="m-0">{{ permissionTag.label }}</a-tag>

    <a-tooltip v-if="isReadOnly" title="当前账号为只读权限，无法修改配置">
      <a-tag color="orange" class="m-0">只读模式</a-tag>
    </a-tooltip>

    <a-button size="small" class="btn-soft-blue" @click="$emit('preview')">
      <template #icon><EyeOutlined /></template>
      预览
    </a-button>

    <a-button size="small" class="btn-soft-cyan" @click="handleExport">
      <template #icon><DownloadOutlined /></template>
      导出
    </a-button>

    <a-upload
      v-if="canImport"
      accept=".json"
      :before-upload="handleImport"
      :show-upload-list="false"
    >
      <a-button size="small" class="btn-soft-green" :loading="importing">
        <template #icon><UploadOutlined /></template>
        导入
      </a-button>
    </a-upload>

    <a-dropdown v-if="canEdit">
      <a-button size="small" class="btn-soft-purple">
        <template #icon><AppstoreOutlined /></template>
        模板
        <DownOutlined class="caret" />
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
  @import '../layout.less';

  .settings-toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    padding-bottom: 4px;

    .caret {
      margin-left: 2px;
      font-size: 11px;
    }
  }

  /* 下拉菜单渲染在 body 下，不能嵌在 .settings-toolbar 里 */
  .template-item {
    display: flex;
    flex-direction: column;
    gap: 2px;

    .template-name {
      font-size: 13px;
      font-weight: 500;
    }

    .template-desc {
      color: var(--text-muted);
      font-size: 11px;
    }
  }
</style>
