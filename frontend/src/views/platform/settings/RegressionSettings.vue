<template>
  <div class="page">
    <SettingsToolbar @preview="showPreview = true" @template-applied="handleReload" @imported="handleReload">
      自动化回归设置
    </SettingsToolbar>

    <ValidationSummary v-if="showValidation && hasErrors" :errors="validationErrors" @close="showValidation = false" />

    <a-tabs class="flow-tabs" :activeKey="tab" destroy-inactive-tab-pane @change="onTabChange">
      <a-tab-pane key="devices">
        <template #tab>
          <span class="menu-chip chip-a"><CloudServerOutlined />基础设备</span>
        </template>
        <p class="hint step-note">配置测试所需的基础设备和服务地址</p>
        <DeviceSettings ref="devicesRef" />
      </a-tab-pane>

      <a-tab-pane key="trigger">
        <template #tab>
          <span class="menu-chip chip-b"><ThunderboltOutlined />触发与执行</span>
        </template>
        <p class="hint step-note">设置自动触发条件、用例筛选和机器选择</p>
        <TriggerSettings ref="triggerRef" />
      </a-tab-pane>

      <a-tab-pane key="notify">
        <template #tab>
          <span class="menu-chip chip-c"><BellOutlined />通知设置</span>
        </template>
        <p class="hint step-note">配置测试结果通知渠道（钉钉、Teams 等）</p>
        <NotifySettings ref="notifyRef" />
      </a-tab-pane>

      <a-tab-pane key="publish">
        <template #tab>
          <span class="menu-chip chip-d"><CloudUploadOutlined />发布配置</span>
        </template>
        <p class="hint step-note">设置测试通过后的自动发布规则</p>
        <PublishSettings ref="publishRef" />
      </a-tab-pane>
    </a-tabs>

    <ConfigPreview :visible="showPreview" @close="showPreview = false" />
  </div>
</template>

<script lang="ts" setup>
  import { computed, ref } from 'vue';
  import { Modal } from 'ant-design-vue';
  import {
    BellOutlined,
    CloudServerOutlined,
    CloudUploadOutlined,
    ThunderboltOutlined,
  } from '@ant-design/icons-vue';
  import { useRoute, useRouter } from 'vue-router';
  import DeviceSettings from './DeviceSettings.vue';
  import TriggerSettings from './TriggerSettings.vue';
  import NotifySettings from './NotifySettings.vue';
  import PublishSettings from './PublishSettings.vue';
  import SettingsToolbar from './components/SettingsToolbar.vue';
  import ConfigPreview from './components/ConfigPreview.vue';
  import ValidationSummary from './components/ValidationSummary.vue';
  import { validateAll } from './lib/validators';
  import { loadSection } from './lib/storage';

  defineOptions({ name: 'RegressionSettings' });

  const TABS = ['devices', 'trigger', 'notify', 'publish'] as const;
  type Tab = (typeof TABS)[number];

  const route = useRoute();
  const router = useRouter();
  const showPreview = ref(false);
  const showValidation = ref(false);
  const validationErrors = ref<Record<string, any>>({});

  const tab = computed<Tab>(() => {
    const q = String(route.query.tab || 'devices');
    return (TABS as readonly string[]).includes(q) ? (q as Tab) : 'devices';
  });

  const devicesRef = ref<{ isDirty?: () => boolean } | null>(null);
  const triggerRef = ref<{ isDirty?: () => boolean } | null>(null);
  const notifyRef = ref<{ isDirty?: () => boolean } | null>(null);
  const publishRef = ref<{ isDirty?: () => boolean } | null>(null);

  const hasErrors = computed(() => Object.keys(validationErrors.value).length > 0);

  // validateCurrent is exposed for external callers (e.g. a save-all action)
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  function _validateCurrent() {
    const allSettings = {
      devices: loadSection('devices'),
      trigger: loadSection('trigger'),
      notify: loadSection('notify'),
      publish: loadSection('publish'),
    };
    validationErrors.value = validateAll(allSettings);
    showValidation.value = hasErrors.value;
    return !hasErrors.value;
  }

  function handleReload() {
    Modal.confirm({
      title: '刷新页面',
      content: '配置已更新，需要刷新页面才能看到新配置。是否立即刷新？',
      okText: '刷新',
      cancelText: '稍后',
      onOk() {
        window.location.reload();
      },
    });
  }

  function dirty() {
    if (tab.value === 'devices') return !!devicesRef.value?.isDirty?.();
    if (tab.value === 'trigger') return !!triggerRef.value?.isDirty?.();
    if (tab.value === 'notify') return !!notifyRef.value?.isDirty?.();
    if (tab.value === 'publish') return !!publishRef.value?.isDirty?.();
    return false;
  }

  function go(next: string) {
    router.replace({ path: '/config/regression', query: { tab: next } });
  }

  function onTabChange(next: string) {
    if (next === tab.value) return;
    if (!dirty()) {
      go(next);
      return;
    }
    Modal.confirm({
      title: '当前页有未保存的修改',
      content: '切换后这些修改会丢失',
      okText: '仍然切换',
      cancelText: '留在本页',
      onOk: () => go(next),
    });
  }
</script>

<style lang="less" scoped>
  .step-note {
    margin: 0 0 16px;
    padding: 8px 12px;
    background: rgba(0, 144, 255, 0.06);
    border-left: 3px solid var(--vben-info);
    color: var(--vben-text-secondary);
    font-size: 13px;
  }

  .flow-tabs {
    :deep(.ant-tabs-nav) {
      margin-bottom: 12px;

      &::before {
        border-bottom: 1px solid rgba(15, 23, 42, 0.12);
      }
    }

    :deep(.ant-tabs-ink-bar) {
      display: none;
    }

    :deep(.ant-tabs-nav-list) {
      gap: 8px;
    }

    :deep(.ant-tabs-tab),
    :deep(.ant-tabs-tab + .ant-tabs-tab) {
      margin: 0;
      padding: 0;
      background: transparent;
    }
  }

  .menu-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 7px 14px;
    border: 1px solid transparent;
    border-radius: 8px;
    background: #fff;
    font-weight: 600;
    line-height: 1.2;
  }

  .chip-a {
    border-color: #30a46c;
    color: #30a46c;
  }

  .chip-b {
    border-color: #0090ff;
    color: #0090ff;
  }

  .chip-c {
    border-color: #6366f1;
    color: #6366f1;
  }

  .chip-d {
    border-color: #f76b15;
    color: #f76b15;
  }

  :deep(.ant-tabs-tab:not(.ant-tabs-tab-active):hover) {
    .chip-a { background: rgba(48, 164, 108, 0.08); }
    .chip-b { background: rgba(0, 144, 255, 0.08); }
    .chip-c { background: rgba(99, 102, 241, 0.08); }
    .chip-d { background: rgba(247, 107, 21, 0.08); }
  }

  :deep(.ant-tabs-tab-active) {
    .chip-a {
      border-color: #30a46c;
      background: #30a46c;
      color: #fff;
    }

    .chip-b {
      border-color: #0090ff;
      background: #0090ff;
      color: #fff;
    }

    .chip-c {
      border-color: #6366f1;
      background: #6366f1;
      color: #fff;
    }

    .chip-d {
      border-color: #f76b15;
      background: #f76b15;
      color: #fff;
    }
  }
</style>
