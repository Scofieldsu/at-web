<template>
  <div class="page" :style="hueVars">
    <ValidationSummary v-if="showValidation && hasErrors" :errors="validationErrors" @close="showValidation = false" />

    <a-tabs class="flow-tabs" :activeKey="tab" destroy-inactive-tab-pane @change="onTabChange">
      <template #rightExtra>
        <SettingsToolbar @preview="showPreview = true" @template-applied="handleReload" @imported="handleReload" />
      </template>

      <a-tab-pane key="devices">
        <template #tab>
          <span class="menu-chip"><CloudServerOutlined />设备与服务</span>
        </template>
        <p class="hint step-note">先确认测试设备和依赖服务地址。</p>
        <DeviceSettings ref="devicesRef" />
      </a-tab-pane>

      <a-tab-pane key="trigger">
        <template #tab>
          <span class="menu-chip"><ThunderboltOutlined />触发与执行</span>
        </template>
        <p class="hint step-note">满足触发条件时，按这里的规则筛选用例、分配机器做回归。</p>
        <TriggerSettings ref="triggerRef" />
      </a-tab-pane>

      <a-tab-pane key="notify">
        <template #tab>
          <span class="menu-chip"><BellOutlined />通知与报告</span>
        </template>
        <p class="hint step-note">执行结束后从这里发通知，并决定结果留多久。</p>
        <NotifySettings ref="notifyRef" />
      </a-tab-pane>

      <a-tab-pane key="publish">
        <template #tab>
          <span class="menu-chip"><CloudUploadOutlined />发布配置</span>
        </template>
        <p class="hint step-note">回归通过后按这里的条件和策略自动发布。</p>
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
  import { moduleHueVars } from '../components/moduleHue';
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
  const hueVars = computed(() => moduleHueVars(route));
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
    router.replace({ path: route.path, query: { tab: next } });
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
  @import '../components/module-tabs.less';

  .page {
    padding: 16px;
  }

  .step-note {
    margin: 0 0 12px;
    color: var(--text-secondary);
    font-size: 12px;
  }

  .flow-tabs {
    :deep(.ant-tabs-nav-list) {
      gap: 20px;
    }

    :deep(.ant-tabs-tab) {
      position: relative;
    }

    /* 流程箭头：实心三角，每个 tab 前 */
    :deep(.ant-tabs-tab + .ant-tabs-tab)::before {
      content: '';
      position: absolute;
      top: 50%;
      left: -14px;
      transform: translateY(-50%);
      width: 0;
      height: 0;
      border-style: solid;
      border-width: 6px 0 6px 9px;
      border-color: transparent transparent transparent var(--text-muted);
      pointer-events: none;
    }
  }
</style>
