<template>
  <div class="page">
    <a-card class="theme-card">
      <template #title>
        <div class="hdr">
          <span class="sec-title tint-indigo"><ClockCircleOutlined />定时任务</span>
          <span v-if="schedules.length" class="hdr-meta">共 {{ schedules.length }} 个，启用 {{ enabledCount }} 个</span>
          <div class="tools">
            <a-button type="primary" size="small" @click="openCreate">新建定时任务</a-button>
            <a-button size="small" :loading="loading" @click="refreshAll">刷新</a-button>
          </div>
        </div>
      </template>

      <a-table
        :data-source="schedules"
        :columns="columns"
        row-key="id"
        size="middle"
        :loading="loading"
        :pagination="{ pageSize: 10 }"
        :scroll="{ x: 1200 }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'name'">
            <span class="strong">{{ record.name || '（未命名）' }}</span>
          </template>
          <template v-else-if="column.key === 'spec'">{{ formatSpec(record.spec) }}</template>
          <template v-else-if="column.key === 'platform'">
            <span class="pf-tag" :class="`pf-${record.platform}`">{{ platformName(record.platform) }}</span>
          </template>
          <template v-else-if="column.key === 'target_machine'">
            <div>{{ machineLabel(record.target_machine) }}</div>
            <div v-if="machineLabel(record.target_machine) !== record.target_machine" class="sub">
              {{ record.target_machine }}
            </div>
          </template>
          <template v-else-if="column.key === 'cases'">
            {{ (record.cases || []).length }} 个
            <a-tooltip
              v-if="hasLegacyPaths(record)"
              title="用例路径是旧格式（缺少 tests/ 前缀），执行机会找不到文件。打开编辑后保存即可修复"
            >
              <WarningOutlined class="warn-icon" />
            </a-tooltip>
          </template>
          <template v-else-if="column.key === 'next_run_at'">
            <span :class="{ muted: !record.enabled }" :title="record.enabled ? undefined : '已停用，不会执行'">
              {{ fmtTime(record.next_run_at) }}
            </span>
          </template>
          <template v-else-if="column.key === 'last_run'">
            <template v-if="record.last_run">
              <a-tooltip :title="lastRunTip(record)">
                <a-tag :color="lastRunColor(record)">{{ lastRunText(record) }}</a-tag>
              </a-tooltip>
              <a v-if="record.last_run.task_id" :href="`#/test/monitor/${record.last_run.task_id}`">
                {{ shortId(record.last_run.task_id) }}
              </a>
              <div class="sub">{{ fmtTime(record.last_run.at) }}</div>
            </template>
            <span v-else class="muted">未执行</span>
          </template>
          <template v-else-if="column.key === 'enabled'">
            <a-switch
              :checked="record.enabled"
              :loading="!!toggling[record.id]"
              checked-children="启用"
              un-checked-children="停用"
              @change="toggleEnabled(record)"
            />
          </template>
          <template v-else-if="column.key === 'action'">
            <a-space :size="6">
              <a-button size="small" @click="openEdit(record)">编辑</a-button>
              <a-button size="small" @click="openHistory(record)">历史</a-button>
              <a-dropdown :trigger="['click']">
                <a-button size="small">更多 <DownOutlined /></a-button>
                <template #overlay>
                  <a-menu @click="(info: any) => onMore(String(info.key), record)">
                    <a-menu-item key="run"><PlayCircleOutlined /> 立即执行</a-menu-item>
                    <a-menu-item key="copy"><CopyOutlined /> 复制任务</a-menu-item>
                    <a-menu-divider />
                    <a-menu-item key="delete" danger><DeleteOutlined /> 删除</a-menu-item>
                  </a-menu>
                </template>
              </a-dropdown>
            </a-space>
          </template>
          <template v-else>{{ record[column.key] }}</template>
        </template>
      </a-table>
    </a-card>

    <!-- 新建 / 编辑 / 复制弹窗 -->
    <a-modal
      v-model:open="modalOpen"
      :title="modalTitle"
      width="720px"
      :confirm-loading="saving"
      @ok="save"
    >
      <a-alert v-if="prefillNote" type="info" show-icon class="mb-3" :message="prefillNote" />
      <a-form :label-col="{ span: 4 }" :wrapper-col="{ span: 19 }">
        <a-form-item label="名称" required>
          <a-input v-model:value="form.name" placeholder="如：每日回归" />
        </a-form-item>

        <a-form-item label="启用">
          <a-switch v-model:checked="form.enabled" />
          <span v-if="formMode === 'copy'" class="hint ml-2">副本默认停用，避免和原任务同时触发</span>
        </a-form-item>

        <a-form-item label="调度周期" required>
          <a-radio-group v-model:value="form.spec.type">
            <a-radio value="daily">每天</a-radio>
            <a-radio value="weekly">每周</a-radio>
            <a-radio value="monthly">每月</a-radio>
            <a-radio value="interval">间隔</a-radio>
          </a-radio-group>
        </a-form-item>

        <a-form-item v-if="form.spec.type === 'daily'" label="执行时间" required>
          <a-time-picker v-model:value="dailyTime" format="HH:mm" :minute-step="5" @change="syncDailyTime" />
        </a-form-item>
        <template v-else-if="form.spec.type === 'weekly'">
          <a-form-item label="星期" required>
            <a-select v-model:value="form.spec.weekdays" mode="multiple" placeholder="选择星期" style="width: 100%">
              <a-select-option v-for="(label, i) in weekdayLabels" :key="i + 1" :value="i + 1">{{ label }}</a-select-option>
            </a-select>
          </a-form-item>
          <a-form-item label="执行时间" required>
            <a-time-picker v-model:value="weeklyTime" format="HH:mm" @change="syncWeeklyTime" />
          </a-form-item>
        </template>
        <template v-else-if="form.spec.type === 'monthly'">
          <a-form-item label="几号" required>
            <a-input-number v-model:value="form.spec.day_of_month" :min="1" :max="31" />
          </a-form-item>
          <a-form-item label="执行时间" required>
            <a-time-picker v-model:value="monthlyTime" format="HH:mm" @change="syncMonthlyTime" />
          </a-form-item>
        </template>
        <a-form-item v-else label="间隔（小时）" required>
          <a-input-number v-model:value="form.spec.interval_hours" :min="1" />
        </a-form-item>

        <a-form-item label="目标机器" required>
          <MachineSelect v-model:value="form.target_machine" placeholder="选择执行机器" class="w-full" />
        </a-form-item>

        <a-form-item label="测试平台" required>
          <a-select v-model:value="form.platform" :options="PLATFORM_OPTIONS" @change="onFormPlatformChange" />
        </a-form-item>

        <a-form-item label="测试用例" required>
          <div class="mb-2">
            <a-button size="small" :loading="loadingCases" @click="loadCases">刷新用例列表</a-button>
            <span class="hint ml-2">已选择 {{ form.cases.length }} 个用例</span>
          </div>
          <div class="case-tree-box">
            <a-tree
              v-if="caseTree.length"
              v-model:expanded-keys="expandedKeys"
              checkable
              :tree-data="caseTree"
              :checked-keys="form.cases"
              :field-names="{ title: 'name', key: 'path', children: 'children' }"
              @check="handleCaseCheck"
            />
            <a-empty v-else description="暂无用例" />
          </div>
        </a-form-item>

        <a-divider>测试计划参数</a-divider>
        <div class="plan-hint">
          触发时按「测试参数」里当前环境的{{ platformName(form.platform) }}配置执行；下面的值只在测试参数没有该平台配置时使用。
          <router-link to="/test/params" @click="modalOpen = false">去测试参数 →</router-link>
        </div>
        <PlatformParamsForm v-model:value="form.plan" :platform="form.platform" :fields="['version', 'shop', 'agent']" />
      </a-form>
    </a-modal>

    <!-- 运行历史：schedules 只存最近一次触发，历史从远程任务记录里按名称和平台匹配 -->
    <a-drawer v-model:open="historyOpen" :title="historyTitle" width="860">
      <template #extra>
        <a-button size="small" :loading="remoteLoading" @click="loadRemoteTasks">刷新</a-button>
      </template>
      <template v-if="historySched">
        <div class="hist-last">
          <span class="hist-k">最近一次触发</span>
          <template v-if="historySched.last_run">
            <span>{{ fmtTime(historySched.last_run.at) }}</span>
            <a-tooltip :title="lastRunTip(historySched)">
              <a-tag :color="lastRunColor(historySched)" class="m-0">{{ lastRunText(historySched) }}</a-tag>
            </a-tooltip>
            <a v-if="historySched.last_run.task_id" :href="`#/test/monitor/${historySched.last_run.task_id}`">
              {{ shortId(historySched.last_run.task_id) }}
            </a>
            <span v-if="historySched.last_run.error" class="err">{{ historySched.last_run.error }}</span>
          </template>
          <span v-else class="muted">还没有触发过</span>
          <span class="grow"></span>
          <span class="muted">下次执行 {{ historySched.enabled ? fmtTime(historySched.next_run_at) : '（已停用）' }}</span>
        </div>

        <a-table
          :data-source="historyRows"
          :columns="historyColumns"
          row-key="task_id"
          size="small"
          :loading="remoteLoading"
          :pagination="{ pageSize: 10, hideOnSinglePage: true }"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'created_at'">{{ fmtTime(record.created_at) }}</template>
            <template v-else-if="column.key === 'status'">
              <a-tooltip :title="record.error || undefined">
                <a-tag :color="statusColor(record.status)">{{ statusText(record.status) }}</a-tag>
              </a-tooltip>
            </template>
            <template v-else-if="column.key === 'machine'">{{ machineLabel(record.machine) }}</template>
            <template v-else-if="column.key === 'summary'">
              <template v-if="record.summary">
                <span class="res-pass">通过 {{ record.summary.passed || 0 }}</span>
                <span class="res-fail">失败 {{ (record.summary.failed || 0) + (record.summary.error || 0) }}</span>
                <span v-if="record.summary.skipped" class="muted">跳过 {{ record.summary.skipped }}</span>
              </template>
              <span v-else class="muted">-</span>
            </template>
            <template v-else-if="column.key === 'duration'">{{ runDuration(record) }}</template>
            <template v-else-if="column.key === 'action'">
              <a-space :size="4">
                <a @click="goTask(record.task_id)">详情</a>
                <a @click="goReport(record.task_id)">报告</a>
              </a-space>
            </template>
          </template>
          <template #emptyText>
            <a-empty description="远程任务记录里没有匹配的运行" />
          </template>
        </a-table>
        <div class="hist-note">
          按任务名称「{{ historyName }}」和平台从远程任务记录匹配（远程任务记录只保留最近 200 条）。
          改名之前的运行、下发失败没有生成任务的触发不在列表里。
        </div>
      </template>
    </a-drawer>
  </div>
</template>

<script lang="ts" setup>
  defineOptions({ name: 'SchedulePage' });
  import { computed, h, onMounted, reactive, ref } from 'vue';
  import { useRoute, useRouter } from 'vue-router';
  import { message, Modal } from 'ant-design-vue';
  import {
    ClockCircleOutlined,
    CopyOutlined,
    DeleteOutlined,
    DownOutlined,
    PlayCircleOutlined,
    WarningOutlined,
  } from '@ant-design/icons-vue';
  import dayjs from 'dayjs';
  import type { Dayjs } from 'dayjs';
  import {
    getSchedules,
    createSchedule,
    updateSchedule,
    deleteSchedule,
    runSchedule,
  } from '@/api/platform/schedules';
  import type { Schedule, ScheduleSpec } from '@/api/platform/schedules';
  import { getMachinesList, machineName } from '@/api/platform/distributed';
  import type { Machine } from '@/api/platform/distributed';
  import http from '@/api/platform/http';
  import {
    PLATFORM_OPTIONS,
    fmtDuration,
    fmtTime,
    platformName,
    statusColor,
    statusText,
  } from './settings/common';
  import MachineSelect from './components/MachineSelect.vue';
  import PlatformParamsForm from './components/PlatformParamsForm.vue';

  /** 跨页约定：执行用例「保存为定时任务」写入，本页读完即删 */
  const PREFILL_KEY = 'at-web.schedule.prefill';

  const route = useRoute();
  const router = useRouter();

  const schedules = ref<Schedule[]>([]);
  const machines = ref<Machine[]>([]);
  const caseTree = ref<any[]>([]);
  const expandedKeys = ref<string[]>([]);
  // 当前平台下真实存在的用例文件路径，用于过滤 a-tree 勾选结果里的分组节点 key
  const caseFiles = ref<Set<string>>(new Set());
  const loadingCases = ref(false);
  const loading = ref(false);
  const saving = ref(false);
  const modalOpen = ref(false);
  const editing = ref<Schedule | null>(null);
  /** 弹窗来源：新建 / 编辑 / 复制 / 从执行用例带入 */
  const formMode = ref<'new' | 'edit' | 'copy' | 'prefill'>('new');
  const prefillNote = ref('');
  const toggling = reactive<Record<string, boolean>>({});
  // /plan/ 当前环境各平台的测试参数，新建时带出版本 / 店铺 / Agent
  const planDefaults = ref<Record<string, any>>({});

  const weekdayLabels = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];

  function emptyForm() {
    return {
      name: '',
      enabled: true,
      spec: {
        type: 'daily',
        time: '02:00',
        weekdays: [1],
        day_of_month: 1,
        interval_hours: 6,
      } as ScheduleSpec,
      target_machine: '',
      platform: 'platform_a',
      cases: [] as string[],
      plan: { version: '', shop: '', agent: '' } as Record<string, any>,
    };
  }
  const form = reactive(emptyForm());

  const dailyTime = ref<Dayjs>(dayjs('02:00', 'HH:mm'));
  const weeklyTime = ref<Dayjs>(dayjs('02:00', 'HH:mm'));
  const monthlyTime = ref<Dayjs>(dayjs('02:00', 'HH:mm'));

  const columns = [
    { title: '名称', key: 'name', width: 160 },
    { title: '调度周期', key: 'spec', width: 150 },
    { title: '平台', key: 'platform', width: 90 },
    { title: '目标机器', key: 'target_machine', width: 150 },
    { title: '用例', key: 'cases', width: 80 },
    { title: '下次执行', key: 'next_run_at', width: 170 },
    { title: '最近执行', key: 'last_run', width: 200 },
    { title: '状态', key: 'enabled', width: 90 },
    { title: '操作', key: 'action', width: 200 },
  ];

  const historyColumns = [
    { title: '触发时间', key: 'created_at', width: 170 },
    { title: '状态', key: 'status', width: 90 },
    { title: '机器', key: 'machine', width: 140 },
    { title: '结果', key: 'summary' },
    { title: '耗时', key: 'duration', width: 90 },
    { title: '操作', key: 'action', width: 90 },
  ];

  const enabledCount = computed(() => schedules.value.filter((s) => s.enabled).length);
  const modalTitle = computed(
    () => ({ new: '新建定时任务', edit: '编辑定时任务', copy: '复制定时任务', prefill: '新建定时任务' })[formMode.value],
  );

  function formatSpec(spec: ScheduleSpec): string {
    if (spec.type === 'daily') return `每天 ${spec.time}`;
    if (spec.type === 'weekly') {
      const days = (spec.weekdays || []).map((d) => weekdayLabels[d - 1]).join('、');
      return `每周${days} ${spec.time}`;
    }
    if (spec.type === 'monthly') return `每月${spec.day_of_month}号 ${spec.time}`;
    return `每${spec.interval_hours}小时`;
  }

  function shortId(id: string): string {
    return id.length > 20 ? `${id.slice(0, 12)}…` : id;
  }

  function machineLabel(ip?: string) {
    const m = machines.value.find((x) => x.ip === ip);
    return (m && machineName(m)) || ip || '-';
  }

  // ── 用例路径 ────────────────────────────────────────────
  // 执行机在项目根下跑 pytest，用例要存成相对项目根的 tests/cases/...（后端自动回归也是这个格式）；
  // 以前存的是相对 tests 目录的 cases/...，编辑时统一转换
  function toCaseKey(p: string): string {
    const s = String(p || '').replace(/\\/g, '/');
    if (s.startsWith('tests/')) return s;
    const i = s.lastIndexOf('/tests/');
    if (i >= 0) return s.slice(i + 1);
    if (s.startsWith('cases/')) return `tests/${s}`;
    return s;
  }

  const hasLegacyPaths = (s: Schedule) =>
    (s.cases || []).some((c) => String(c).replace(/\\/g, '/').startsWith('cases/'));

  // ── 远程任务记录：最近执行的真实结果 + 运行历史 ─────────────
  const remoteTasks = ref<any[]>([]);
  const remoteLoading = ref(false);
  const remoteById = computed(() => new Map(remoteTasks.value.map((t) => [t.task_id, t])));

  async function loadRemoteTasks() {
    remoteLoading.value = true;
    try {
      const { data } = await http.get('/tasks/remote-list');
      remoteTasks.value = Array.isArray(data) ? data : [];
    } catch {
      remoteTasks.value = [];
    } finally {
      remoteLoading.value = false;
    }
  }

  const lastRunEntry = (s: Schedule) => (s.last_run?.task_id ? remoteById.value.get(s.last_run.task_id) : undefined);

  // last_run.status 只表示是否成功下发；能在远程任务记录里找到时显示真实执行状态
  function lastRunText(s: Schedule) {
    const e = lastRunEntry(s);
    if (e) return statusText(e.status);
    const st = s.last_run?.status;
    if (st === 'success') return '已下发';
    if (st === 'failed') return '下发失败';
    return statusText(st);
  }

  function lastRunColor(s: Schedule) {
    const e = lastRunEntry(s);
    if (e) return statusColor(e.status);
    const st = s.last_run?.status;
    if (st === 'success') return 'blue';
    return statusColor(st);
  }

  function lastRunTip(s: Schedule) {
    if (s.last_run?.error) return s.last_run.error;
    return lastRunEntry(s) ? undefined : '只记录了是否成功下发，执行结果见任务详情';
  }

  const historyOpen = ref(false);
  const historySched = ref<Schedule | null>(null);
  const historyName = computed(() => {
    const s = historySched.value;
    return s ? s.name || `定时:${s.id}` : '';
  });
  const historyTitle = computed(() => `运行历史 · ${historySched.value?.name || ''}`);

  // 定时触发时后端以 name（空时为「定时:<id>」）、source=scheduled 写入远程任务索引
  const historyRows = computed(() => {
    const s = historySched.value;
    if (!s) return [];
    const lastId = s.last_run?.task_id;
    return remoteTasks.value
      .filter(
        (t) =>
          (lastId && t.task_id === lastId) ||
          (t.source === 'scheduled' && t.name === historyName.value && (!t.platform || t.platform === s.platform)),
      )
      .sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
  });

  function runDuration(t: any) {
    if (t.duration) return fmtDuration(t.duration);
    if (t.finished_at && t.created_at) return fmtDuration(t.finished_at - t.created_at);
    return '-';
  }

  async function openHistory(s: Schedule) {
    historySched.value = s;
    historyOpen.value = true;
    await loadRemoteTasks();
  }

  function goTask(id: string) {
    router.push(`/test/monitor/${id}`);
  }

  function goReport(id: string) {
    router.push(`/test/report?task=${encodeURIComponent(id)}`);
  }

  // ── 数据加载 ────────────────────────────────────────────
  async function loadSchedules() {
    loading.value = true;
    try {
      const res = await getSchedules();
      schedules.value = res.data.schedules || [];
    } catch {
      message.error('加载定时任务失败');
    } finally {
      loading.value = false;
    }
  }

  function refreshAll() {
    loadSchedules();
    loadRemoteTasks();
  }

  async function loadMachines() {
    try {
      const res = await getMachinesList();
      machines.value = res.data.data || [];
    } catch {
      /* 忽略 */
    }
  }

  async function loadPlanDefaults() {
    try {
      const { data } = await http.get('/plan/');
      planDefaults.value = data.plan || {};
    } catch {
      planDefaults.value = {};
    }
  }

  /** 新建时把「测试参数」里该平台的版本 / 店铺 / Agent 带进表单 */
  function applyPlanDefaults() {
    const cfg = planDefaults.value[form.platform] || {};
    form.plan = { version: cfg.version || '', shop: cfg.shop || '', agent: cfg.agent || '' };
  }

  async function loadCases() {
    loadingCases.value = true;
    try {
      const res = await http.get('/cases/', {
        params: { directory: 'cases', marks: form.platform },
      });
      const cases = res.data || [];
      const tree: any[] = [];
      const map: Record<string, any> = {};
      const files = new Set<string>();
      cases.forEach((c: any) => {
        const p = c.platform || 'other';
        if (!map[p]) {
          map[p] = { name: platformName(p), path: p, children: [], selectable: false };
          tree.push(map[p]);
        }
        // c.file 相对 tests 目录（cases/...），存相对项目根的路径
        const key = toCaseKey(`tests/${c.file}`);
        map[p].children.push({ name: c.name, path: key });
        files.add(key);
      });
      caseTree.value = tree;
      caseFiles.value = files;
      expandedKeys.value = tree.map((n) => n.path);
      // 用例列表变了（切换平台、用例文件被删）时丢掉已不存在的勾选，避免提交幽灵路径。
      // 编辑已有任务时这会改动用户原本保存的选择，所以要提示，不能默默丢。
      const normalized = [...new Set(form.cases.map(toCaseKey))];
      const kept = normalized.filter((f) => files.has(f));
      if (kept.length !== normalized.length) {
        const dropped = normalized.length - kept.length;
        if (formMode.value === 'edit' || formMode.value === 'copy') {
          message.warning(`已忽略 ${dropped} 个在当前平台下不存在的用例，保存后将不再包含`);
        }
      }
      form.cases = kept;
    } catch {
      message.error('加载用例列表失败');
    } finally {
      loadingCases.value = false;
    }
  }

  function onFormPlatformChange() {
    if (formMode.value === 'new' || formMode.value === 'prefill') applyPlanDefaults();
    loadCases();
  }

  function handleCaseCheck(checkedKeys: any) {
    const keys: string[] = checkedKeys.checked || checkedKeys;
    // 只保留真实用例文件：checkStrictly=false 时 rc-tree 会在某平台下全部子节点
    // 被勾选后把「平台分组节点」的 key（如 platform_a）也放进 checkedKeys，
    // 它不是文件路径，提交给 pytest 会直接报「找不到用例」。
    form.cases = keys.filter((k) => caseFiles.value.has(k));
  }

  function syncTimeToSpec(t: Dayjs | null) {
    if (t) form.spec.time = t.format('HH:mm');
  }

  function syncDailyTime(t: Dayjs | null) {
    if (form.spec.type === 'daily') syncTimeToSpec(t);
  }

  function syncWeeklyTime(t: Dayjs | null) {
    if (form.spec.type === 'weekly') syncTimeToSpec(t);
  }

  function syncMonthlyTime(t: Dayjs | null) {
    if (form.spec.type === 'monthly') syncTimeToSpec(t);
  }

  function setTimes(t: string) {
    dailyTime.value = dayjs(t, 'HH:mm');
    weeklyTime.value = dayjs(t, 'HH:mm');
    monthlyTime.value = dayjs(t, 'HH:mm');
  }

  function defaultMachine() {
    return machines.value[0]?.ip || '';
  }

  function openCreate() {
    editing.value = null;
    formMode.value = 'new';
    prefillNote.value = '';
    Object.assign(form, emptyForm());
    setTimes('02:00');
    if (!form.target_machine) form.target_machine = defaultMachine();
    applyPlanDefaults();
    modalOpen.value = true;
    loadCases();
  }

  /** 编辑 / 复制共用：把已有任务的字段装进表单 */
  function fillFrom(s: Schedule) {
    const base = emptyForm();
    Object.assign(form, {
      name: s.name,
      enabled: s.enabled,
      spec: { ...base.spec, ...s.spec, weekdays: [...(s.spec.weekdays || base.spec.weekdays || [])] },
      target_machine: s.target_machine,
      platform: s.platform,
      cases: [...(s.cases || [])],
      plan: { ...(s.plan || {}) },
    });
    setTimes(s.spec.time || '02:00');
  }

  function openEdit(s: Schedule) {
    editing.value = s;
    formMode.value = 'edit';
    prefillNote.value = '';
    fillFrom(s);
    modalOpen.value = true;
    loadCases();
  }

  function openCopy(s: Schedule) {
    editing.value = null;
    formMode.value = 'copy';
    prefillNote.value = '';
    fillFrom(s);
    form.name = `${s.name || '定时任务'}（副本）`;
    form.enabled = false;
    modalOpen.value = true;
    loadCases();
  }

  // ── ?prefill=1：执行用例「保存为定时任务」带过来的平台、用例、机器 ──
  async function applyPrefill() {
    if (!route.query.prefill) return;
    const raw = sessionStorage.getItem(PREFILL_KEY);
    sessionStorage.removeItem(PREFILL_KEY);
    const { prefill: _p, ...rest } = route.query;
    router.replace({ path: route.path, query: rest });
    if (!raw) return;
    let data: { name?: string; platform?: string; cases?: string[]; marks?: string[]; mark_expr?: string; machine?: string };
    try {
      data = JSON.parse(raw);
    } catch {
      message.warning('带入的定时任务数据无法解析');
      return;
    }

    editing.value = null;
    formMode.value = 'prefill';
    Object.assign(form, emptyForm());
    setTimes('02:00');
    if (data.name) form.name = data.name;
    if (PLATFORM_OPTIONS.some((p) => p.value === data.platform)) form.platform = data.platform as string;
    form.target_machine = data.machine || defaultMachine();
    applyPlanDefaults();
    prefillNote.value = '';
    modalOpen.value = true;

    await loadCases();
    const wanted = [...new Set((Array.isArray(data.cases) ? data.cases : []).map(toCaseKey))];
    form.cases = wanted.filter((f) => caseFiles.value.has(f));
    const notes = [`已从执行用例带入 ${form.cases.length} 个用例`];
    const missed = wanted.length - form.cases.length;
    if (missed > 0) notes.push(`${missed} 个在${platformName(form.platform)}的用例列表里没找到，未带入`);
    if (data.mark_expr || data.marks?.length) {
      notes.push(`Mark 筛选（${data.mark_expr || data.marks!.join('、')}）没有带入：定时任务目前按整个用例文件执行`);
    }
    prefillNote.value = notes.join('；');
  }

  async function save() {
    if (!form.name) {
      message.error('请填写名称');
      return;
    }
    if (!form.target_machine) {
      message.error('请选择目标机器');
      return;
    }
    if (!form.cases.length) {
      message.error('请选择测试用例');
      return;
    }
    if (form.spec.type === 'weekly' && !(form.spec.weekdays || []).length) {
      message.error('请选择星期');
      return;
    }

    saving.value = true;
    try {
      const payload = { ...form, cases: form.cases.map(toCaseKey) };
      if (editing.value) {
        await updateSchedule(editing.value.id, payload);
      } else {
        await createSchedule(payload);
      }
      message.success('已保存');
      modalOpen.value = false;
      await loadSchedules();
    } catch (e: any) {
      message.error(e?.response?.data?.error || '保存失败');
    } finally {
      saving.value = false;
    }
  }

  async function toggleEnabled(s: Schedule) {
    toggling[s.id] = true;
    try {
      await updateSchedule(s.id, { enabled: !s.enabled });
      s.enabled = !s.enabled;
    } catch {
      message.error('操作失败');
    } finally {
      toggling[s.id] = false;
    }
  }

  async function runNow(s: Schedule) {
    try {
      const res = await runSchedule(s.id);
      if (res.data.success) {
        const id = res.data.task_id;
        if (id) {
          message.success({
            content: () =>
              h('span', [
                '已触发执行 ',
                h(
                  'a',
                  { onClick: () => router.push(`/test/monitor?mode=remote&focus=${encodeURIComponent(id)}`) },
                  '查看任务 →',
                ),
              ]),
            duration: 5,
          });
        } else {
          message.success('已触发执行');
        }
        await loadSchedules();
        loadRemoteTasks();
      } else {
        message.error(res.data.error || '触发失败');
      }
    } catch (e: any) {
      message.error(e?.response?.data?.error || '触发失败');
    }
  }

  async function removeSchedule(s: Schedule) {
    try {
      await deleteSchedule(s.id);
      message.success('已删除');
      await loadSchedules();
    } catch (e: any) {
      message.error(e?.response?.data?.error || '删除失败');
    }
  }

  function onMore(key: string, s: Schedule) {
    if (key === 'run') {
      Modal.confirm({
        title: '立即执行该定时任务？',
        content: `向 ${machineLabel(s.target_machine)} 下发 ${(s.cases || []).length} 个用例，不影响原定的执行周期`,
        okText: '立即执行',
        onOk: () => runNow(s),
      });
    } else if (key === 'copy') {
      openCopy(s);
    } else if (key === 'delete') {
      Modal.confirm({
        title: `删除定时任务「${s.name || s.id}」？`,
        content: '删除后不能恢复，已经产生的任务记录和报告不受影响。',
        okText: '删除',
        okButtonProps: { danger: true },
        onOk: () => removeSchedule(s),
      });
    }
  }

  onMounted(async () => {
    loadSchedules();
    loadRemoteTasks();
    await Promise.all([loadMachines(), loadPlanDefaults()]);
    await applyPrefill();
  });
</script>

<style lang="less" scoped>
  @import './settings/layout.less';

  .page {
    padding: 16px;
  }

  .hdr {
    display: flex;
    gap: 12px;
    align-items: center;
  }

  .hdr-meta {
    color: var(--text-secondary);
    font-size: var(--vben-font-size-sm);
    font-weight: 400;
  }

  .tools {
    display: flex;
    gap: 8px;
    margin-left: auto;
  }

  .muted {
    color: var(--text-muted);
  }

  .sub {
    color: var(--text-muted);
    font-size: 12px;
  }

  .warn-icon {
    margin-left: 4px;
    color: var(--hue-orange-text);
  }

  .w-full {
    width: 100%;
  }

  .mb-2 {
    margin-bottom: 8px;
  }

  .mb-3 {
    margin-bottom: 12px;
  }

  .ml-2 {
    margin-left: 8px;
  }

  .hint {
    color: var(--text-secondary);
    font-size: var(--vben-font-size-sm);
  }

  .case-tree-box {
    max-height: 300px;
    padding: 6px 8px;
    overflow: auto;
    border: 1px solid var(--border-color);
    border-radius: 6px;
  }

  .plan-hint {
    margin-bottom: 12px;
    color: var(--text-secondary);
    font-size: var(--vben-font-size-sm);
  }

  .hist-last {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 10px;
    align-items: center;
    margin-bottom: 12px;
    padding: 10px 12px;
    border: 1px solid var(--border-color);
    border-radius: 8px;
    background: var(--bg-card-alt);
    font-size: 13px;
  }

  .hist-k {
    color: var(--text-secondary);
    font-weight: 600;
  }

  .grow {
    flex: 1;
  }

  .hist-note {
    margin-top: 10px;
    color: var(--text-muted);
    font-size: 12px;
  }

  .res-pass {
    margin-right: 8px;
    color: var(--hue-green-text);
  }

  .res-fail {
    margin-right: 8px;
    color: var(--hue-red-text);
  }
</style>
