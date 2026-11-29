<template>
  <div class="popup-sim-container">
    <!-- 状态条 -->
    <div class="status-bar">
      <span class="stat">
        <span class="dot" :class="bar.dot" /><span class="strong">{{ bar.text }}</span>
      </span>
      <template v-if="status && !statusError">
        <span v-if="hasOpen" class="stat muted small">
          模拟器 PID {{ status.running.join('、') }} · 由被测应用自动关闭或人工点「确定」
        </span>
        <span class="stat">
          <span class="dot" :class="status.exe_exists ? 'ok' : 'bad'" />模拟器{{ status.exe_exists ? '就绪' : '不存在' }}
        </span>
        <span v-if="historyRows.length" class="stat muted small">最近弹出 {{ historyRows[0].at }}</span>
      </template>
      <span v-if="statusError" class="stat err small ellipsis" :title="statusError">{{ statusError }}</span>
      <span class="grow" />
      <span class="stat muted small">{{ statusError ? '上次成功' : '刷新于' }} {{ lastText }}</span>
      <a-button size="small" :loading="refreshing" @click="refreshAll"><ReloadOutlined />刷新</a-button>
    </div>

    <!-- 触发 -->
    <a-card :class="['theme-card', 'trigger-card', { running: hasOpen }]">
      <template #title>
        <span class="sec-title" :class="hasOpen ? 'sec-status tint-red' : 'tint-red'">
          <AlertOutlined />系统硬错误框（模拟）
        </span>
      </template>
      <template #extra>
        <HelpPopover>
          <div class="tips-item">演示环境不真正弹框，全部为模拟记录，弹出约 5-8 秒后自动标记「已关闭」</div>
          <div class="tips-item">真实实现中框由<strong>系统</strong>弹出，与线上真实框一样，不属于模拟器进程</div>
          <div class="tips-item">框关闭后模拟器进程退出，所以「未关闭」就表示框还在屏幕上</div>
          <div class="tips-item">平台不负责关框：由被测应用自动关闭，或人工点「确定」</div>
          <div class="tips-item">运行中约 60 秒内应被被测应用关掉；登录前弹出，登录应能正常完成</div>
          <div class="tips-item">回归项：被测应用自己弹出的提示框不应被关掉</div>
        </HelpPopover>
      </template>
      <a-form layout="inline" class="trigger-form">
        <a-form-item label="模式">
          <a-radio-group v-model:value="mode" :disabled="triggering || !status?.exe_exists">
            <a-radio v-for="(label, key) in status?.modes || defaultModes" :key="key" :value="key">
              {{ label }}
            </a-radio>
          </a-radio-group>
        </a-form-item>
        <a-form-item v-if="mode === 'std'" label="内层状态码">
          <a-input
            v-model:value="code"
            allow-clear
            placeholder="0xc000012d"
            :disabled="triggering"
            style="width: 180px"
          />
        </a-form-item>
        <a-form-item>
          <a-button
            type="primary"
            danger
            :loading="triggering"
            :disabled="!status?.exe_exists"
            @click="handleTrigger"
          >
            <AlertOutlined />弹出（模拟）
          </a-button>
        </a-form-item>
      </a-form>
      <a-alert v-if="status && !status.exe_exists" type="error" show-icon class="mt">
        <template #message>模拟器不存在</template>
        <template #description>
          请部署 {{ status.exe_name }}。路径：{{ status.exe_path }}
        </template>
      </a-alert>
    </a-card>

    <!-- 最近记录 · 处理日志 -->
    <LogEventsCard
      title="处理日志"
      records-title="最近记录"
      :records-count="historyRows.length"
      :events="eventData?.events || []"
      :keywords="eventData?.keywords || []"
      :log-file="eventData?.log_file || status?.log_file || ''"
      :log-missing="!!eventData && !eventData.exists"
      :keyword-color="keywordColor"
      @refresh="onLogRefresh"
    >
      <template #records>
        <a-table
          :data-source="historyRows"
          :columns="HISTORY_COLUMNS"
          size="small"
          :pagination="false"
          row-key="pid"
          :locale="{ emptyText: '还没有弹出记录（服务重启后会清空）' }"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.dataIndex === 'alive'">
              <a-tag :color="record.alive ? 'red' : 'green'">
                {{ record.alive ? '未关闭' : '已关闭' }}
              </a-tag>
            </template>
            <template v-else-if="column.dataIndex === 'mode'">
              {{ modeName(record.mode) }}
            </template>
            <template v-else-if="column.dataIndex === 'args'">
              {{ (record.args || []).join(' ') || '-' }}
            </template>
          </template>
        </a-table>
      </template>
    </LogEventsCard>
  </div>
</template>

<script setup lang="ts">
  import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
  import { message } from 'ant-design-vue';
  import { AlertOutlined, ReloadOutlined } from '@ant-design/icons-vue';
  import {
    getPopupSimEvents,
    getPopupSimStatus,
    triggerPopupSim,
    type PopupSimEvents,
    type PopupSimMode,
    type PopupSimStatus,
  } from '@/api/fault/popup';
  import { useFaultStatusStore } from '@/store/modules/faultStatus';
  import HelpPopover from '@/views/platform/components/HelpPopover.vue';
  import LogEventsCard from '@/views/platform/components/LogEventsCard.vue';
  import type { LogEventsTab } from '@/views/platform/components/LogEventsCard.vue';
  import { fmtTime } from '@/views/platform/settings/common';

  const HISTORY_COLUMNS = [
    { title: '时间', dataIndex: 'at', width: 180 },
    { title: '模式', dataIndex: 'mode', width: 140 },
    { title: '参数', dataIndex: 'args', ellipsis: true },
    { title: 'PID', dataIndex: 'pid', width: 100 },
    { title: '状态', dataIndex: 'alive', width: 100 },
  ];

  const defaultModes: Record<PopupSimMode, string> = {
    zh: '线上原文（中文标题）',
    std: '系统标准硬错误（标题由系统按语言生成）',
  };

  const fault = useFaultStatusStore();

  const status = ref<PopupSimStatus | null>(null);
  const statusError = ref('');
  const lastAt = ref(0);
  const refreshing = ref(false);
  const eventData = ref<PopupSimEvents | null>(null);
  const mode = ref<PopupSimMode>('zh');
  const code = ref('');
  const triggering = ref(false);

  const openCount = computed(() => status.value?.running?.length || 0);
  const hasOpen = computed(() => openCount.value > 0);
  const statusText = computed(() => {
    const n = openCount.value;
    return n > 0 ? `${n} 个框未关闭` : '当前没有模拟框';
  });
  const bar = computed(() => {
    if (statusError.value) return { dot: 'bad', text: '状态获取失败' };
    if (!status.value) return { dot: '', text: '加载中…' };
    return { dot: hasOpen.value ? 'warn' : '', text: statusText.value };
  });
  const historyRows = computed(() => status.value?.history || []);
  const lastText = computed(() => (lastAt.value ? fmtTime(lastAt.value).slice(11) : '-'));

  function modeName(m: PopupSimMode) {
    const label = (status.value?.modes || defaultModes)[m];
    return label ? label.split('（')[0] : m;
  }

  function keywordColor(line: string) {
    if (line.includes('关闭成功')) return 'green';
    if (line.includes('已清理')) return 'blue';
    if (line.includes('检测到')) return 'orange';
    return 'default';
  }

  function errMsg(e: any, fallback: string) {
    return e?.response?.data?.message || e?.message || fallback;
  }

  async function fetchStatus() {
    try {
      status.value = await getPopupSimStatus();
      statusError.value = '';
      lastAt.value = Date.now();
    } catch (e) {
      console.error('获取弹窗模拟状态失败:', e);
      statusError.value = errMsg(e, '获取弹窗模拟状态失败');
    }
  }

  async function fetchEvents() {
    try {
      eventData.value = await getPopupSimEvents();
    } catch (e) {
      console.error('获取弹窗模拟日志失败:', e);
    }
  }

  async function refreshAll() {
    refreshing.value = true;
    try {
      await Promise.all([fetchStatus(), fetchEvents()]);
    } finally {
      refreshing.value = false;
    }
  }

  function onLogRefresh(tab: LogEventsTab) {
    if (tab === 'records') fetchStatus();
    else fetchEvents();
  }

  async function handleTrigger() {
    triggering.value = true;
    try {
      const body: { mode: PopupSimMode; code?: string } = { mode: mode.value };
      if (mode.value === 'std') {
        const trimmed = code.value.trim();
        if (trimmed) body.code = trimmed;
      }
      const res = await triggerPopupSim(body);
      if (res.success) {
        message.success(res.message);
        fault.refresh(['popup']);
      } else {
        message.error({ content: res.message, duration: 8 });
      }
    } catch (e: any) {
      message.error({ content: errMsg(e, '弹出失败'), duration: 8 });
    } finally {
      triggering.value = false;
      await Promise.all([fetchStatus(), fetchEvents()]);
    }
  }

  // 框由被测应用或人工关闭，页面轮询发现数量变化时同步顶栏和标签状态点
  watch(openCount, (n, prev) => {
    if (n !== prev && status.value) fault.refresh(['popup']);
  });

  let timer: number | null = null;
  onMounted(async () => {
    await Promise.all([fetchStatus(), fetchEvents()]);
    timer = window.setInterval(() => {
      fetchStatus();
      fetchEvents();
    }, 3000);
  });
  onUnmounted(() => {
    if (timer) clearInterval(timer);
  });
</script>

<style scoped lang="less">
  @import '../platform/settings/layout.less';

  .popup-sim-container {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 16px;
  }

  .trigger-card.running {
    border-color: var(--hue-red);
  }

  .trigger-form {
    row-gap: 8px;
  }

  .mt {
    margin-top: 12px;
  }

  .muted {
    color: var(--text-secondary);
  }

  .ellipsis {
    max-width: 420px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
