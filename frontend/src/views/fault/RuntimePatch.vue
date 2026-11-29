<template>
  <div class="patch-container">
    <!-- 状态条 -->
    <div class="status-bar">
      <span class="stat">
        <span class="dot" :class="bar.dot" /><span class="strong">{{ bar.text }}</span>
      </span>
      <template v-if="status && !statusError">
        <span v-if="liveActive" class="stat">
          <a-tag color="red" class="m-0">{{ liveActive.no }}. {{ liveActive.title }}</a-tag>
          <span class="muted small">PID {{ liveActive.pid ?? '-' }}</span>
        </span>
        <span class="stat">
          <span class="dot" :class="status.is_admin ? 'ok' : 'warn'" />服务{{ status.is_admin ? '管理员' : '非管理员' }}
        </span>
        <span v-if="!status.tool_ready" class="stat err">注入工具未就绪</span>
      </template>
      <span v-if="statusError" class="stat err small ellipsis" :title="statusError">{{ statusError }}</span>
      <span class="grow" />
      <span class="stat muted small">{{ statusError ? '上次成功' : '刷新于' }} {{ lastText }}</span>
      <a-button size="small" :loading="refreshing" @click="refreshAll"><ReloadOutlined />刷新</a-button>
      <a-button
        v-if="liveActive"
        size="small"
        danger
        :loading="removing"
        :disabled="busy"
        @click="handleRemove"
      >
        <PoweroffOutlined />移除补丁
      </a-button>
    </div>

    <!-- 工具条：注入目标 -->
    <a-card class="theme-card toolbar-card">
      <div class="toolbar">
        <span class="tb-label">注入目标</span>
        <a-select
          v-model:value="pidChoice"
          class="target-select"
          :disabled="busy"
          :options="targetOptions"
        />
        <span class="muted">目标进程：{{ status?.target_name || '-' }}</span>
      </div>
    </a-card>

    <a-alert v-if="active?.mode === 'always' && active.stale" type="warning" show-icon>
      <template #message>补丁已失效</template>
      <template #description>目标进程已退出。客户端重启后补丁失效，需要重新注入。</template>
    </a-alert>
    <a-alert v-if="status && !status.is_admin" type="warning" show-icon>
      <template #message>服务不是管理员</template>
      <template #description>注入被测客户端需要管理员权限，否则注入器会失败。</template>
    </a-alert>
    <a-alert v-if="status && !status.tool_ready" type="error" show-icon>
      <template #message>注入工具未就绪</template>
      <template #description>注入器需要专用解释器与注入依赖，请先部署。</template>
    </a-alert>

    <!-- 场景：左列表 · 右吸附注入面板 -->
    <a-row :gutter="[16, 16]">
      <a-col :xs="24" :lg="14" :xxl="15">
        <a-card class="theme-card">
          <template #title>
            <span class="sec-title tint-orange"><ExperimentOutlined />场景（{{ scenarios.length }}）</span>
          </template>
          <template #extra>
            <HelpPopover>
              <div class="tips-item">补丁注入正在运行的<strong>被测客户端主进程</strong>（{{ status?.target_name || 'client-a' }}），跳过守护进程</div>
              <div class="tips-item">真实实现需要 <strong>管理员</strong> 与注入依赖；演示环境已模拟就绪</div>
              <div class="tips-item">只有标记「可用」的场景可以注入，其余显示「未实现」</div>
              <div class="tips-item">客户端重启后补丁失效，需重新注入</div>
              <div class="tips-item">同时只能注入一个场景。已有补丁时再注入，会先还原当前这条</div>
              <div class="tips-item">移除补丁会再注入一次，模式为关闭</div>
              <div class="tips-item">演示环境不真实改内存，全部为模拟状态与日志</div>
              <div class="tips-item">下方事件按所选场景的日志关键词筛选当天日志</div>
            </HelpPopover>
          </template>
          <a-empty v-if="!scenarios.length" :description="status ? '没有场景' : '加载中…'" />
          <div v-for="group in groups" :key="group.name" class="group">
            <div class="group-title">
              {{ group.name }}<span class="group-count">{{ group.items.length }}</span>
            </div>
            <div
              v-for="s in group.items"
              :key="s.key"
              class="scenario"
              :class="{
                on: selectedKey === s.key,
                live: liveActive?.key === s.key,
                off: !s.available,
              }"
              @click="selectScenario(s)"
            >
              <div class="scenario-head">
                <a-radio :checked="selectedKey === s.key" :disabled="!s.available" />
                <span class="no">{{ s.no }}</span>
                <span class="title">{{ s.title }}</span>
                <a-tag :color="riskColor(s.risk)">{{ s.risk_label }}</a-tag>
                <a-tag v-if="liveActive?.key === s.key" color="red">生效中</a-tag>
                <a-tag v-else-if="s.available" color="blue">可用</a-tag>
                <a-tag v-else>未实现</a-tag>
              </div>
              <div class="desc">{{ s.desc }}</div>
            </div>
          </div>
        </a-card>
      </a-col>

      <a-col :xs="24" :lg="10" :xxl="9">
        <div class="side-sticky">
          <a-card :class="['theme-card', 'side-card', { live: !!liveActive }]">
            <template #title>
              <span class="sec-title" :class="liveActive ? 'sec-status tint-red' : 'tint-red'">
                <ThunderboltOutlined />已选场景 · 注入
              </span>
            </template>
            <template v-if="selected">
              <div class="sel-head">
                <span class="no">{{ selected.no }}</span>
                <span class="title">{{ selected.title }}</span>
              </div>
              <div class="sel-tags">
                <a-tag :color="riskColor(selected.risk)">{{ selected.risk_label }}</a-tag>
                <a-tag v-if="liveActive?.key === selected.key" color="red">生效中</a-tag>
              </div>
              <div class="sel-desc">{{ selected.desc }}</div>

              <a-form layout="vertical" class="sel-params">
                <a-form-item
                  v-for="(sample, name) in selected.params"
                  :key="name"
                  :label="String(name)"
                >
                  <a-input-number
                    v-if="typeof sample === 'number'"
                    v-model:value="draft[name]"
                    :precision="0"
                    style="width: 100%"
                  />
                  <a-input
                    v-else
                    v-model:value="draft[name]"
                    allow-clear
                    :placeholder="paramPlaceholder(String(name))"
                  />
                </a-form-item>
                <div v-if="!Object.keys(selected.params).length" class="muted no-params">
                  此场景无参数
                </div>
              </a-form>

              <div class="sel-target">
                <span class="muted">注入到</span>
                <span class="mono small">{{ targetText }}</span>
              </div>
              <div class="sel-actions">
                <a-button
                  type="primary"
                  danger
                  block
                  :loading="applying"
                  :disabled="busy || !canTarget"
                  @click="handleApply"
                >
                  <ThunderboltOutlined />{{ replacing ? '替换当前补丁' : '注入' }}
                </a-button>
                <a-button
                  v-if="liveActive"
                  danger
                  block
                  :loading="removing"
                  :disabled="busy"
                  @click="handleRemove"
                >
                  <PoweroffOutlined />移除当前补丁
                </a-button>
              </div>
              <div v-if="replacing && liveActive" class="replace-hint">
                当前生效的是「{{ liveActive.no }}. {{ liveActive.title }}」。注入本场景会先还原它。
              </div>
            </template>
            <a-empty v-else description="从左侧选择一个场景" />
            <div v-if="feedback" class="feedback" :class="feedbackOk ? 'ok' : 'bad'">{{ feedback }}</div>
          </a-card>
        </div>
      </a-col>
    </a-row>

    <!-- 补丁记录 · 事件 -->
    <LogEventsCard
      title="事件"
      records-title="补丁记录"
      :records-count="activeRows.length"
      :events="eventData?.events || []"
      :keywords="eventData?.keywords || []"
      :log-file="eventData?.log_file || status?.log_file || ''"
      :log-missing="!!eventData && !eventData.exists"
      keywords-empty-text="先选择一个场景"
      @refresh="onLogRefresh"
    >
      <template #records>
        <a-table
          :data-source="activeRows"
          :columns="ACTIVE_COLUMNS"
          size="small"
          :pagination="false"
          row-key="rowKey"
          :locale="{ emptyText: '未注入' }"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.dataIndex === 'scenario'">
              <template v-if="record.key">{{ record.no }}. {{ record.title }}</template>
              <span v-else class="muted">-</span>
            </template>
            <template v-else-if="column.dataIndex === 'params'">
              <template v-if="Object.keys(record.params || {}).length">
                <a-tag v-for="(val, name) in record.params" :key="String(name)">{{ name }}={{ val }}</a-tag>
              </template>
              <span v-else>-</span>
            </template>
            <template v-else-if="column.dataIndex === 'state'">
              <a-tag :color="activeStateColor(record)">{{ activeStateText(record) }}</a-tag>
            </template>
            <template v-else-if="column.dataIndex === 'action'">
              <a-button
                v-if="record.mode === 'always' && !record.stale"
                type="link"
                danger
                size="small"
                :loading="removing"
                :disabled="busy"
                @click="handleRemove"
              >
                移除
              </a-button>
              <span v-else class="muted">-</span>
            </template>
          </template>
        </a-table>
        <pre v-if="status?.status_lines?.length" class="status-log">{{ status.status_lines.join('\n') }}</pre>
      </template>
    </LogEventsCard>
  </div>
</template>

<script setup lang="ts">
  import { computed, onMounted, onUnmounted, reactive, ref } from 'vue';
  import { message, Modal } from 'ant-design-vue';
  import {
    ExperimentOutlined,
    PoweroffOutlined,
    ReloadOutlined,
    ThunderboltOutlined,
  } from '@ant-design/icons-vue';
  import {
    applyPatch,
    getPatchEvents,
    getPatchScenarios,
    getPatchStatus,
    removePatch,
    type ActivePatch,
    type PatchEvents,
    type PatchProcess,
    type PatchRisk,
    type PatchScenario,
    type PatchStatus,
  } from '@/api/fault/patch';
  import { useFaultStatusStore } from '@/store/modules/faultStatus';
  import HelpPopover from '@/views/platform/components/HelpPopover.vue';
  import LogEventsCard from '@/views/platform/components/LogEventsCard.vue';
  import type { LogEventsTab } from '@/views/platform/components/LogEventsCard.vue';
  import { fmtTime } from '@/views/platform/settings/common';

  const ACTIVE_COLUMNS = [
    { title: 'PID', dataIndex: 'pid', width: 90 },
    { title: '场景', dataIndex: 'scenario', width: 240 },
    { title: '参数', dataIndex: 'params' },
    { title: '注入时间', dataIndex: 'injected_at', width: 170 },
    { title: '结果', dataIndex: 'message', ellipsis: true },
    { title: '状态', dataIndex: 'state', width: 90 },
    { title: '操作', dataIndex: 'action', width: 80 },
  ];

  const fault = useFaultStatusStore();

  const scenarios = ref<PatchScenario[]>([]);
  const status = ref<PatchStatus | null>(null);
  const statusError = ref('');
  const lastAt = ref(0);
  const refreshing = ref(false);
  const eventData = ref<PatchEvents | null>(null);
  const selectedKey = ref('');
  const draft = reactive<Record<string, number | string>>({});
  const pidChoice = ref(0);
  const applying = ref(false);
  const removing = ref(false);
  const feedback = ref('');
  const feedbackOk = ref(true);

  const busy = computed(() => applying.value || removing.value);
  const active = computed(() => status.value?.active ?? null);
  /** 同一时间只有一个补丁：mode=always 且进程还在才算生效 */
  const liveActive = computed(() =>
    active.value?.mode === 'always' && !active.value.stale ? active.value : null,
  );
  const statusText = computed(() => {
    if (liveActive.value) return '补丁生效中';
    if (active.value?.mode === 'always' && active.value.stale) return '补丁已失效';
    return '未注入';
  });

  const bar = computed(() => {
    const name = status.value?.target_name || '被测客户端';
    if (statusError.value) return { dot: 'bad', text: `${name} · 状态获取失败` };
    if (!status.value) return { dot: '', text: '加载中…' };
    return { dot: liveActive.value ? 'warn' : '', text: `${name} · ${statusText.value}` };
  });

  const lastText = computed(() => (lastAt.value ? fmtTime(lastAt.value).slice(11) : '-'));

  /** 手动选了 PID 用它；否则交给后端自动选主进程 */
  const chosenPid = computed((): number | null => (pidChoice.value > 0 ? pidChoice.value : null));
  const canTarget = computed(() => chosenPid.value != null || !!status.value?.selected_pid);

  const replacing = computed(
    () => !!liveActive.value?.key && liveActive.value.key !== selectedKey.value,
  );

  const selected = computed(() => scenarios.value.find((s) => s.key === selectedKey.value) || null);

  const currentProcess = computed((): PatchProcess | null => {
    const pid = chosenPid.value ?? status.value?.selected_pid;
    if (!pid) return null;
    return status.value?.processes?.find((p) => p.pid === pid) || null;
  });

  const targetText = computed(() => {
    const p = currentProcess.value;
    if (p) return `PID ${p.pid} · ${p.role} · ${status.value?.target_name || '-'}`;
    return '未找到被测客户端';
  });

  const targetOptions = computed(() => {
    const sel = status.value?.selected_pid;
    return [
      { value: 0, label: `自动（${sel ? `主进程 ${sel}` : '未找到被测客户端'}）` },
      ...(status.value?.processes || []).map((p) => ({
        value: p.pid,
        label: `PID ${p.pid} · ${p.role} · 父 ${p.ppid} · ${p.memory_mb}MB`,
        disabled: isDaemon(p),
      })),
    ];
  });

  const activeRows = computed(() =>
    active.value ? [{ ...active.value, rowKey: `${active.value.pid}-${active.value.key}` }] : [],
  );

  const groups = computed(() => {
    const order: string[] = [];
    for (const s of scenarios.value) if (!order.includes(s.group)) order.push(s.group);
    return order.map((name) => ({ name, items: scenarios.value.filter((s) => s.group === name) }));
  });

  function isDaemon(p: PatchProcess) {
    return p.role.includes('守护');
  }

  function riskColor(risk: PatchRisk) {
    return risk === 'high' ? 'red' : risk === 'medium' ? 'orange' : 'green';
  }

  function activeStateText(row: ActivePatch) {
    if (row.mode === 'always' && row.stale) return '已失效';
    if (row.mode === 'always') return '生效中';
    return '已移除';
  }

  function activeStateColor(row: ActivePatch) {
    if (row.mode === 'always' && row.stale) return 'orange';
    if (row.mode === 'always') return 'red';
    return 'default';
  }

  function paramPlaceholder(name: string) {
    if (name === 'target') return '留空取第一行';
    return '';
  }

  function loadDraft(params: Record<string, number | string>) {
    Object.keys(draft).forEach((k) => delete draft[k]);
    Object.assign(draft, params);
  }

  function selectScenario(s: PatchScenario) {
    if (!s.available || selectedKey.value === s.key) return;
    selectedKey.value = s.key;
    feedback.value = '';
    loadDraft(s.params);
    fetchEvents();
  }

  function errMsg(e: any, fallback: string) {
    return e?.response?.data?.message || e?.message || fallback;
  }

  function buildParams(s: PatchScenario) {
    const out: Record<string, number | string> = {};
    for (const [name, sample] of Object.entries(s.params)) {
      const value = draft[name];
      if (typeof sample === 'number') {
        const n = typeof value === 'number' ? value : Number(value);
        if (!Number.isInteger(n)) throw new Error(`${name} 须为整数`);
        out[name] = n;
      } else {
        out[name] = value == null ? '' : String(value);
      }
    }
    return out;
  }

  async function loadAll() {
    try {
      const [sc, st] = await Promise.all([getPatchScenarios(), getPatchStatus()]);
      scenarios.value = sc;
      status.value = st;
      statusError.value = '';
      lastAt.value = Date.now();
      const prefer = st.active?.key;
      const first =
        scenarios.value.find((s) => s.key === prefer && s.available) ||
        scenarios.value.find((s) => s.available);
      if (first) {
        selectedKey.value = first.key;
        loadDraft(first.params);
        await fetchEvents();
      }
    } catch (e) {
      console.error('加载补丁数据失败:', e);
      statusError.value = errMsg(e, '加载补丁数据失败');
    }
  }

  async function fetchStatus() {
    try {
      status.value = await getPatchStatus();
      statusError.value = '';
      lastAt.value = Date.now();
    } catch (e) {
      console.error('获取补丁状态失败:', e);
      statusError.value = errMsg(e, '获取补丁状态失败');
    }
  }

  async function fetchEvents() {
    if (!selectedKey.value) return;
    const scenarioKey = selectedKey.value;
    try {
      const data = await getPatchEvents(scenarioKey);
      if (selectedKey.value !== scenarioKey) return;
      eventData.value = data;
    } catch (e) {
      console.error('获取日志事件失败:', e);
    }
  }

  async function refreshAll() {
    refreshing.value = true;
    try {
      // 场景还没拿到时（首次加载失败）整体重载
      if (!scenarios.value.length) await loadAll();
      else await Promise.all([fetchStatus(), fetchEvents()]);
    } finally {
      refreshing.value = false;
    }
  }

  function onLogRefresh(tab: LogEventsTab) {
    if (tab === 'records') fetchStatus();
    else fetchEvents();
  }

  function confirmReplace(current: string, next: string) {
    return new Promise<boolean>((resolve) => {
      Modal.confirm({
        title: '同时只能有一个补丁',
        content: `将先还原「${current}」，再注入「${next}」。两个场景不会一起生效。`,
        okText: '替换',
        cancelText: '取消',
        onOk: () => resolve(true),
        onCancel: () => resolve(false),
      });
    });
  }

  async function handleApply() {
    const s = scenarios.value.find((item) => item.key === selectedKey.value);
    if (!s) return;
    let params: Record<string, number | string>;
    try {
      params = buildParams(s);
    } catch (e: any) {
      feedback.value = e?.message || '参数不正确';
      feedbackOk.value = false;
      return;
    }
    if (replacing.value && liveActive.value) {
      const ok = await confirmReplace(
        `${liveActive.value.no}. ${liveActive.value.title}`,
        `${s.no}. ${s.title}`,
      );
      if (!ok) return;
    }
    applying.value = true;
    feedback.value = '';
    try {
      const res = await applyPatch({ key: s.key, params, pid: chosenPid.value });
      feedback.value = res.message;
      feedbackOk.value = res.success;
      if (res.success) {
        message.success(res.message);
        fault.refresh(['patch']);
      } else {
        message.error({ content: res.message, duration: 8 });
      }
    } catch (e: any) {
      feedback.value = errMsg(e, '注入失败');
      feedbackOk.value = false;
      message.error({ content: feedback.value, duration: 8 });
    } finally {
      applying.value = false;
      await Promise.all([fetchStatus(), fetchEvents()]);
    }
  }

  async function handleRemove() {
    removing.value = true;
    try {
      const res = await removePatch(active.value?.pid ?? chosenPid.value);
      feedback.value = res.message;
      feedbackOk.value = res.success;
      if (res.success) message.success(res.message);
      else message.warning(res.message);
      fault.refresh(['patch']);
    } catch (e: any) {
      feedback.value = errMsg(e, '移除失败');
      feedbackOk.value = false;
      message.error({ content: feedback.value, duration: 8 });
    } finally {
      removing.value = false;
      await Promise.all([fetchStatus(), fetchEvents()]);
    }
  }

  let timer: number | null = null;

  onMounted(async () => {
    await loadAll();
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

  .patch-container {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 16px;
  }

  .muted {
    color: var(--text-secondary);
    font-size: 12px;
  }

  .ellipsis {
    max-width: 420px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .toolbar-card :deep(.ant-card-body) {
    padding: 12px 16px;
  }

  .toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 10px;
  }

  .tb-label {
    color: var(--text-secondary);
    font-size: 13px;
  }

  .target-select {
    min-width: 320px;
    max-width: 560px;
  }

  .status-log {
    margin: 12px 0 0;
    max-height: 140px;
    overflow: auto;
    padding: 8px 10px;
    border-radius: 6px;
    background: var(--bg-card-alt);
    border: 1px solid var(--border-color);
    font-size: 12px;
    line-height: 1.5;
    white-space: pre-wrap;
    word-break: break-all;
  }

  .group {
    margin-bottom: 8px;
  }

  .group-title {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 8px 0;
    font-size: 13px;
    font-weight: 600;
    color: var(--text-secondary);
  }

  .group-count {
    padding: 0 6px;
    border-radius: 9px;
    background: rgba(var(--fg-rgb), 0.06);
    font-size: 12px;
    font-weight: 400;
    line-height: 18px;
  }

  .scenario {
    margin-bottom: 6px;
    padding: 8px 12px;
    border: 1px solid var(--border-color);
    border-radius: 8px;
    cursor: pointer;
    transition:
      border-color 150ms ease-out,
      background 150ms ease-out;

    &:hover:not(.off) {
      border-color: var(--border-input);
    }

    &.on {
      border-color: var(--hue-red);
      background: rgba(var(--hue-red-rgb), 0.03);
    }

    &.live {
      background: rgba(var(--hue-red-rgb), 0.06);
    }

    &.off {
      cursor: default;
      opacity: 0.72;
    }
  }

  .scenario-head {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px 8px;

    :deep(.ant-tag) {
      margin: 0;
    }
  }

  .no {
    color: var(--text-secondary);
    font-variant-numeric: tabular-nums;
  }

  .title {
    font-weight: 600;
  }

  .desc {
    margin: 4px 0 0 24px;
    color: var(--text-secondary);
    font-size: 12px;
    line-height: 1.5;
  }

  .side-sticky {
    position: sticky;
    top: 16px;
  }

  .side-card.live {
    border-color: var(--hue-red);
  }

  .sel-head {
    display: flex;
    align-items: baseline;
    gap: 8px;
    font-size: 15px;
  }

  .sel-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-top: 8px;

    :deep(.ant-tag) {
      margin: 0;
    }
  }

  .sel-desc {
    margin-top: 8px;
    color: var(--text-secondary);
    font-size: 12px;
    line-height: 1.6;
  }

  .sel-params {
    margin-top: 12px;

    :deep(.ant-form-item) {
      margin-bottom: 12px;
    }
  }

  .no-params {
    margin-bottom: 12px;
  }

  .sel-target {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 8px;
    align-items: baseline;
    margin-bottom: 10px;
    padding-top: 10px;
    border-top: 1px dashed var(--border-color);
  }

  .sel-actions {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .replace-hint {
    margin-top: 8px;
    color: var(--hue-orange-text);
    font-size: 12px;
    line-height: 1.5;
  }

  .feedback {
    max-height: 240px;
    margin-top: 8px;
    overflow: auto;
    font-size: 12px;
    white-space: pre-wrap;

    &.ok {
      color: var(--hue-green-text);
    }

    &.bad {
      color: var(--hue-red-text);
    }
  }
</style>
