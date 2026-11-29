<template>
  <div class="dash">
    <!-- 顶部 5 张状态卡片 -->
    <div class="cards">
      <template v-if="!firstLoaded">
        <div
          v-for="cls in SKELETON_CARDS"
          :key="cls"
          class="stat-card theme-card skeleton-card"
          :class="cls"
        >
          <a-skeleton active avatar :title="{ width: '50%' }" :paragraph="{ rows: 1, width: '80%' }" />
        </div>
      </template>
      <template v-else>
      <!-- 机器在线（最左，加高展示机器明细） -->
      <div class="stat-card theme-card machine-card" @click="go('/prepare/machines')">
        <!-- 左侧：统计数字 -->
        <div class="mc-head">
          <div class="stat-icon" :class="machineStatus.color">
            <ClusterOutlined :style="{ fontSize: '22px' }" />
          </div>
          <div class="stat-body">
            <div class="stat-label">机器在线</div>
            <div class="stat-value">{{ machineStatus.online }} / {{ machineStatus.total }}</div>
            <div class="stat-sub">{{ machineStatus.text }}</div>
          </div>
        </div>
        <!-- 右侧：本机在第一行，对准两台测试机之间的空档，并与测试机空一行 -->
        <div class="mc-list">
          <div
            v-for="m in localMachines"
            :key="machineKey(m)"
            class="mc-local-row"
            :class="{ 'has-pair': remoteMachines.length >= 2 }"
          >
            <template v-if="remoteMachines.length >= 2">
              <div class="mc-half">
                <div class="mc-item mc-ghost" aria-hidden="true">
                  <span class="mc-name">{{ machineName(remoteMachines[0]) || '-' }}</span>
                  <a-tag v-if="remoteMachines[0].current_task" color="processing" class="mc-tag">{{ remoteMachines[0].current_task.name }}</a-tag>
                  <a-tag v-else-if="remoteMachines[0].idle" color="success" class="mc-tag">空闲</a-tag>
                  <span v-else class="mc-offline">未就绪</span>
                </div>
                <div class="mc-bridge">
                  <div class="mc-item mc-link" title="用这台机器执行用例" @click.stop="runOn(m)">
                    <span class="mc-name">{{ machineName(m) || '-' }}</span>
                    <a-tag v-if="m.current_task" color="processing" class="mc-tag">{{ m.current_task.name }}</a-tag>
                    <a-tag v-else-if="m.idle" color="success" class="mc-tag">空闲</a-tag>
                    <span v-else class="mc-offline">未就绪</span>
                  </div>
                </div>
              </div>
              <div class="mc-half">
                <div class="mc-item mc-ghost" aria-hidden="true">
                  <span class="mc-name">{{ machineName(remoteMachines[1]) || '-' }}</span>
                  <a-tag v-if="remoteMachines[1].current_task" color="processing" class="mc-tag">{{ remoteMachines[1].current_task.name }}</a-tag>
                  <a-tag v-else-if="remoteMachines[1].idle" color="success" class="mc-tag">空闲</a-tag>
                  <span v-else class="mc-offline">未就绪</span>
                </div>
              </div>
            </template>
            <div v-else class="mc-item mc-link" title="用这台机器执行用例" @click.stop="runOn(m)">
              <span class="mc-name">{{ machineName(m) || '-' }}</span>
              <a-tag v-if="m.current_task" color="processing" class="mc-tag">{{ m.current_task.name }}</a-tag>
              <a-tag v-else-if="m.idle" color="success" class="mc-tag">空闲</a-tag>
              <span v-else class="mc-offline">未就绪</span>
            </div>
          </div>
          <div v-if="remoteMachines.length" class="mc-rest">
            <div
              v-for="m in remoteMachines"
              :key="machineKey(m)"
              class="mc-item mc-link"
              title="用这台机器执行用例"
              @click.stop="runOn(m)"
            >
              <span class="mc-name">{{ machineName(m) || '-' }}</span>
              <a-tag v-if="m.current_task" color="processing" class="mc-tag">{{ m.current_task.name }}</a-tag>
              <a-tag v-else-if="m.idle" color="success" class="mc-tag">空闲</a-tag>
              <span v-else class="mc-offline">未就绪</span>
            </div>
          </div>
          <div v-if="!machines.length" class="mc-empty">暂无机器</div>
        </div>
      </div>

      <!-- 测试版本：按当前环境显示测试参数里各平台版本，与最新版本不一致时高亮提示；点击进测试参数页 -->
      <div class="stat-card theme-card version-card" @click="go('/test/params')">
        <div class="stat-icon neutral">
          <TagOutlined :style="{ fontSize: '22px' }" />
        </div>
        <div class="ver-body">
          <div class="stat-label">测试版本</div>
          <div class="ver-cols">
            <div
              v-for="p in platformRows"
              :key="p.value"
              class="ver-col"
              :class="{ stale: p.stale }"
            >
              <span class="pf-mark" :class="p.mark">{{ p.markChar }}</span>
              <span class="ver-col-name">{{ p.label }}</span>
              <a-tooltip
                v-if="p.stale"
                :title="`${p.label} 最新版本为 ${p.latest}`"
                placement="top"
              >
                <span class="ver-col-ver">{{ p.version || '—' }}</span>
              </a-tooltip>
              <span v-else class="ver-col-ver" :title="`${p.label} ${p.version || '未配置'}`">
                {{ p.version || '—' }}
              </span>
            </div>
          </div>
          <div v-if="stalePlatforms.length" class="ver-stale-tip">
            <ExclamationCircleOutlined />
            <span>{{ staleText }}</span>
          </div>
        </div>
      </div>

      <div class="stat-card theme-card" @click="go('/prepare/proxy')">
        <div class="stat-icon" :class="proxy.running ? 'ok' : 'off'">
          <ApiOutlined :style="{ fontSize: '22px' }" />
        </div>
        <div class="stat-body">
          <div class="stat-label">代理状态</div>
          <div class="stat-value">{{ proxy.running ? '运行中' : '已停止' }}</div>
          <div class="stat-sub">PID {{ proxy.pid ?? '-' }} · 规则 {{ proxy.rules_count ?? 0 }}</div>
        </div>
      </div>

      <div class="stat-card theme-card" @click="go('/test/monitor')">
        <div class="stat-icon" :class="taskStat.running ? 'busy' : 'neutral'">
          <BarChartOutlined :style="{ fontSize: '22px' }" />
        </div>
        <div class="stat-body">
          <div class="stat-label">运行中任务</div>
          <div class="stat-value">{{ taskStat.running }}</div>
          <div class="stat-sub" :title="`待执行 ${taskStat.pending} · 今日完成 ${taskStat.doneToday}`">
            本机 {{ taskStat.localRunning }} · 远程 {{ taskStat.remoteRunning }} · 今日完成 {{ taskStat.doneToday }}
          </div>
        </div>
      </div>

      <div class="stat-card theme-card" @click="go('/test/report')">
        <div class="ring" :style="ringStyle">
          <span class="ring-num">{{ passRate === null ? '—' : passRate + '%' }}</span>
        </div>
        <div class="stat-body">
          <div class="stat-label">最近通过率</div>
          <div class="stat-value">{{ passRate === null ? '暂无' : passRate + '%' }}</div>
          <div class="stat-sub">{{ passedCount }} / {{ recentReports.length }} 次通过</div>
        </div>
      </div>
      </template>
    </div>

    <!-- 需要关注的失败：全宽横幅，没有失败时整条隐藏 -->
    <a-card v-if="failedReports.length" class="theme-card fail-card">
        <template #title>
          <div class="hdr">
            <span class="fail-title sec-title sec-status tint-red">
              <span class="fail-x">✗</span>
              需要关注的失败（{{ failedReports.length }}）
            </span>
            <a-button type="link" size="small" @click="go('/test/report')">全部报告 →</a-button>
          </div>
        </template>
        <a-table
          :data-source="failedReports"
          :columns="failColumns"
          :pagination="false"
          row-key="file"
          size="small"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'case_name'">
              <span class="fail-name">{{ record.case_name || '未命名' }}</span>
            </template>
            <template v-else-if="column.key === 'detail'">
              <span class="status-badge failed">{{ failDetail(record.summary) }}</span>
            </template>
            <template v-else-if="column.key === 'time'">
              {{ fmtTime(record.created) }}
            </template>
            <template v-else-if="column.key === 'action'">
              <a-button type="link" size="small" @click="go(`/test/report?open=${record.file}`)">
                看报告
              </a-button>
            </template>
          </template>
        </a-table>
    </a-card>

    <!-- 中部：有数据的卡片两列排；空的卡片压成底下一行提示，把空间让给有数据的卡 -->
    <div class="mid">
      <!-- 定时任务速览（启用中的定时计划：名称/周期/下次执行/最近结果） -->
      <a-card
        v-if="!loaded.schedules || enabledSchedules.length || errs.schedules"
        class="theme-card"
        :body-style="{ padding: '0 4px 4px' }"
      >
        <template #title>
          <div class="hdr">
            <span class="sec-title tint-cyan"><FieldTimeOutlined />定时任务速览</span>
            <a-button type="link" size="small" @click="go('/test/schedule')">全部 →</a-button>
          </div>
        </template>
        <div v-if="errs.schedules" class="load-err">
          定时任务加载失败
          <a-button type="link" size="small" @click="loadSchedules">重试</a-button>
        </div>
        <a-table
          v-else
          :data-source="enabledSchedules"
          :columns="scheduleColumns"
          :pagination="false"
          :loading="!loaded.schedules"
          row-key="id"
          size="small"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'name'">
              <span class="fail-name">{{ record.name }}</span>
            </template>
            <template v-else-if="column.key === 'spec'">
              {{ specText(record.spec) }}
            </template>
            <template v-else-if="column.key === 'next_run_at'">
              {{ fmtTime(record.next_run_at) }}
            </template>
            <template v-else-if="column.key === 'last'">
              <a-tag v-if="record.last_run" :color="lastRunColor(record.last_run.status)">
                {{ lastRunText(record.last_run.status) }}
              </a-tag>
              <span v-else class="muted">未运行</span>
            </template>
          </template>
        </a-table>
      </a-card>

      <a-card
        v-if="!tasksStore.loaded || recentTasks.length"
        class="theme-card"
        :body-style="{ padding: '0 4px 4px' }"
      >
        <template #title>
          <div class="hdr">
            <span class="sec-title tint-indigo"><CarryOutOutlined />最近测试任务</span>
            <a-button type="link" size="small" @click="go('/test/monitor')">全部 →</a-button>
          </div>
        </template>
        <a-table
          :data-source="recentTasks"
          :columns="taskColumns"
          :pagination="false"
          :loading="!tasksStore.loaded"
          :row-key="(r: any) => `${r.kind}-${r.id}`"
          size="small"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'name'">
              {{ record.name || String(record.id || '').slice(0, 8) + '…' }}
            </template>
            <template v-else-if="column.key === 'kind'">
              <span class="muted">{{ record.kind === 'remote' ? '远程' : '本机' }}</span>
            </template>
            <template v-else-if="column.key === 'status'">
              <a-tag :color="statusColor(record.status)">{{ statusText(record.status) }}</a-tag>
            </template>
            <template v-else-if="column.key === 'created_at'">
              {{ fmtTime(record.created_at) }}
            </template>
            <template v-else-if="column.key === 'action'">
              <a-button
                type="link"
                size="small"
                @click="go(`/test/monitor?mode=${record.kind}&focus=${record.id}`)"
              >
                详情
              </a-button>
            </template>
          </template>
        </a-table>
      </a-card>

      <a-card
        v-if="!loaded.reports || recentReports.length || errs.reports"
        class="theme-card"
        :body-style="{ padding: '0 4px 4px' }"
      >
        <template #title>
          <div class="hdr">
            <span class="sec-title tint-blue"><FileDoneOutlined />最近测试报告</span>
            <a-button type="link" size="small" @click="go('/test/report')">全部 →</a-button>
          </div>
        </template>
        <div v-if="errs.reports" class="load-err">
          最近报告加载失败
          <a-button type="link" size="small" @click="loadReports">重试</a-button>
        </div>
        <a-table
          v-else
          :data-source="recentReports.slice(0, 8)"
          :columns="reportColumns"
          :pagination="false"
          :loading="!loaded.reports"
          row-key="file"
          size="small"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'result'">
              <span v-if="resultHasData(record.summary)" class="mini-stats">
                <span v-for="seg in resultSegments(record.summary)" :key="seg.key" class="ms" :class="seg.cls">
                  {{ seg.label }} <b>{{ seg.n }}</b>
                </span>
              </span>
              <span v-else class="muted">无数据</span>
            </template>
            <template v-else-if="column.key === 'duration'">
              {{ record.duration ? record.duration.toFixed(1) + 's' : '-' }}
            </template>
            <template v-else-if="column.key === 'action'">
              <a-button type="link" size="small" @click="go(`/test/report?open=${record.file}`)">
                报告
              </a-button>
            </template>
          </template>
        </a-table>
      </a-card>

      <!-- 回归流水线速览：新版本触发的回归，按平台 × 环境取最近一次；没有任何记录时不显示 -->
      <a-card v-if="pipeRows.length" class="theme-card" :body-style="{ padding: '8px 12px 12px' }">
        <template #title>
          <div class="hdr">
            <span class="sec-title tint-green"><DeploymentUnitOutlined />回归流水线</span>
            <span class="pipe-sum">
              <span v-if="pipeSum.run">回归中 <b>{{ pipeSum.run }}</b></span>
              <span v-if="pipeSum.bad" class="bad">未通过 <b>{{ pipeSum.bad }}</b></span>
              <a-button type="link" size="small" @click="go('/test/monitor?mode=remote')">远程任务 →</a-button>
            </span>
          </div>
        </template>
        <div class="pipe-mini">
          <div v-for="row in pipeRows" :key="row.platform" class="pm-row">
            <span class="pm-pf">{{ platformName(row.platform) }}</span>
            <a-tooltip v-for="c in row.cells" :key="c.env" :title="c.tip || undefined">
              <span class="pm-cell" :class="[c.level, { link: !!c.to }]" @click="openPipe(c.to)">
                <span class="pm-env">{{ c.env }}</span>
                <span class="pm-text">{{ c.text }}</span>
                <span v-if="c.sub" class="pm-sub">{{ c.sub }}</span>
              </span>
            </a-tooltip>
          </div>
        </div>
      </a-card>
    </div>

    <div v-if="emptyHints.length" class="empty-strip">
      <span v-for="h in emptyHints" :key="h.key" class="empty-hint">
        <component :is="h.icon" class="empty-hint__icon" />
        {{ h.text }}
        <a-button type="link" size="small" @click="go(h.path)">{{ h.action }}</a-button>
      </span>
    </div>

    <!-- 底部：版本质量概览（默认展开） -->
    <a-collapse v-model:activeKey="verActiveKeys" class="theme-card ver-collapse" :bordered="false">
      <a-collapse-panel key="versions">
        <template #header>
          <span class="sec-title tint-purple"><AuditOutlined />版本质量概览</span>
        </template>
        <template #extra>
          <a-button type="link" size="small" @click.stop="go('/test/versions')">详情 →</a-button>
        </template>
        <div v-if="versionOverview.length" class="ver-grid">
          <span
            v-for="v in versionOverview"
            :key="v.platform"
            class="ver-item"
            :class="{ clickable: v.version }"
            :title="v.version ? '查看这个版本的测试记录' : ''"
            @click="v.version && go(`/test/versions?platform=${v.platform}&version=${encodeURIComponent(v.version)}`)"
          >
            <span class="ver-platform">{{ platformName(v.platform) }}</span>
            <span class="ver-ver">{{ v.version || '—' }}</span>
            <span
              v-if="v.passed !== null"
              class="status-badge"
              :class="v.passed ? 'passed' : 'failed'"
            >{{ v.passed ? '通过' : '失败' }}</span>
            <span v-else class="status-badge skipped">未测</span>
          </span>
        </div>
        <div v-else class="empty">暂无版本记录</div>
      </a-collapse-panel>
    </a-collapse>
  </div>
</template>

<script lang="ts" setup>
  defineOptions({ name: 'DashboardIndex' });
  import { ref, reactive, computed, onMounted, onUnmounted } from 'vue';
  import type { Component } from 'vue';
  import { useRouter } from 'vue-router';
  import { ApiOutlined, BarChartOutlined, ClusterOutlined, CarryOutOutlined, FileDoneOutlined, AuditOutlined, FieldTimeOutlined, TagOutlined, ExclamationCircleOutlined, DeploymentUnitOutlined } from '@ant-design/icons-vue';
  import type { RouteLocationRaw } from 'vue-router';
  import http from '@/api/platform/http';
  import { getMachinesList, isMachineOnline, machineName } from '@/api/platform/distributed';
  import type { Machine, RemoteTaskEntry } from '@/api/platform/distributed';
  import { PLATFORMS, platformName, statusColor, statusText } from './settings/common';
  import { findRegression, fmtShort, isTerminal, monitorLink, reportLink, taskResult } from './settings/regression';
  import type { StepLevel } from './settings/regression';
  import { getSchedules } from '@/api/platform/schedules';
  import type { Schedule } from '@/api/platform/schedules';
  import { useTasksStore } from '@/store/modules/tasks';

  const router = useRouter();
  const tasksStore = useTasksStore();

  const proxy = ref<any>({});
  const recentReports = ref<any[]>([]);
  const versionOverview = ref<any[]>([]);
  const machines = ref<Machine[]>([]);
  const schedules = ref<Schedule[]>([]);
  // 测试版本卡：各平台（当前环境测试参数版本 + 最新版本；环境在页面左上角已显示，卡片内不重复）
  const planVersions = ref<Record<string, string>>({});
  const latestVersions = ref<Record<string, string>>({});
  // 版本质量概览默认展开
  const verActiveKeys = ref<string[]>(['versions']);
  let timer: ReturnType<typeof setInterval> | null = null;

  // 首屏数据回来前显示骨架，避免指标卡先闪一下「0 / 0」「已停止」
  const firstLoaded = ref(false);
  const SKELETON_CARDS = ['machine-card', 'version-card', 'sk-proxy', 'sk-tasks', 'sk-pass'];

  // 中部卡片：首次加载完成前显示加载态，加载失败给重试，空了就收进底部提示行
  const loaded = reactive({ schedules: false, reports: false });
  const errs = reactive({ schedules: false, reports: false });

  const taskColumns = [
    { title: '名称', key: 'name', ellipsis: true },
    { title: '来源', key: 'kind', width: 60 },
    { title: '状态', key: 'status', width: 90 },
    { title: '创建时间', key: 'created_at', width: 110 },
    { title: '', key: 'action', width: 64 },
  ];
  const reportColumns = [
    { title: '任务名', dataIndex: 'case_name', key: 'case_name', ellipsis: true },
    { title: '结果', key: 'result', width: 210 },
    { title: '耗时', key: 'duration', width: 70 },
    { title: '', key: 'action', width: 64 },
  ];
  const failColumns = [
    { title: '任务名', key: 'case_name', ellipsis: true },
    { title: '失败情况', key: 'detail', width: 160 },
    { title: '时间', key: 'time', width: 150 },
    { title: '', key: 'action', width: 90 },
  ];
  const scheduleColumns = [
    { title: '名称', key: 'name', ellipsis: true },
    { title: '周期', key: 'spec', width: 110 },
    { title: '下次执行', key: 'next_run_at', width: 120 },
    { title: '最近', key: 'last', width: 84 },
  ];

  // 回归流水线速览：任务取 tasksStore 已在轮询的远程索引，只看新版本触发（source=auto_version）的回归
  const PIPE_ENVS = ['dev', 'prod'] as const;

  interface PipeCell {
    env: string;
    level: StepLevel;
    text: string;
    sub: string;
    tip: string;
    to: RouteLocationRaw | null;
  }

  const pipeRows = computed(() => {
    const tasks = (tasksStore.remoteTasks as RemoteTaskEntry[]).filter((t) => t.source === 'auto_version');
    const rows = PLATFORMS.map((platform) => ({
      platform,
      cells: PIPE_ENVS.map((env): PipeCell => {
        const t = findRegression(tasks, { env, platform });
        if (!t) return { env, level: 'idle', text: '无记录', sub: '', tip: '', to: null };
        const r = taskResult(t);
        return {
          env,
          level: r.level,
          text: r.text,
          sub: t.version || '',
          tip: [t.machine, fmtShort(t.created_at), r.detail].filter(Boolean).join(' · '),
          to: isTerminal(t) ? reportLink(t.task_id) : monitorLink(t.task_id),
        };
      }),
    }));
    return rows.some((r) => r.cells.some((c) => c.level !== 'idle')) ? rows : [];
  });

  const pipeSum = computed(() => {
    const cells = pipeRows.value.flatMap((r) => r.cells);
    const n = (l: StepLevel) => cells.filter((c) => c.level === l).length;
    return { run: n('run'), bad: n('bad') };
  });

  function openPipe(to: RouteLocationRaw | null) {
    if (to) router.push(to);
  }

  function go(path: string) {
    router.push(path);
  }
  function runOn(m: Machine) {
    go(`/test/cases?machine=${encodeURIComponent(m.ip)}`);
  }
  function reportPassed(row: any) {
    const s = row.summary || {};
    return !s.failed && !s.error;
  }
  /** 结果列横排迷你统计：通过 13 / 失败 1 / 跳过 1 */
  function resultSegments(s: any) {
    if (!s || typeof s !== 'object') return [];
    const segs: Array<{ key: string; cls: string; label: string; n: number }> = [];
    if (s.passed) segs.push({ key: 'passed', cls: 'passed', label: '通过', n: s.passed });
    if (s.failed) segs.push({ key: 'failed', cls: 'failed', label: '失败', n: s.failed });
    if (s.error) segs.push({ key: 'error', cls: 'failed', label: '错误', n: s.error });
    if (s.skipped) segs.push({ key: 'skipped', cls: 'skipped', label: '跳过', n: s.skipped });
    return segs;
  }
  function resultHasData(s: any) {
    return resultSegments(s).length > 0;
  }

  const recentTasks = computed(() => tasksStore.allTasks.slice(0, 6));

  const taskStat = computed(() => {
    const list = tasksStore.allTasks;
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todayTs = startOfToday.getTime() / 1000;
    const running = list.filter((t: any) => t.status === 'running');
    return {
      running: running.length,
      localRunning: running.filter((t: any) => t.kind === 'local').length,
      remoteRunning: running.filter((t: any) => t.kind === 'remote').length,
      pending: list.filter((t: any) => t.status === 'pending').length,
      doneToday: list.filter(
        (t: any) =>
          (t.status === 'success' || t.status === 'failed') &&
          (t.finished_at || t.created_at) >= todayTs,
      ).length,
    };
  });

  const emptyHints = computed(() => {
    const hints: { key: string; icon: Component; text: string; action: string; path: string }[] = [];
    if (loaded.schedules && !errs.schedules && !enabledSchedules.value.length) {
      hints.push({ key: 'schedules', icon: FieldTimeOutlined, text: '暂无启用的定时任务', action: '去创建', path: '/test/schedule' });
    }
    if (tasksStore.loaded && !recentTasks.value.length) {
      hints.push({ key: 'tasks', icon: CarryOutOutlined, text: '暂无测试任务', action: '去执行用例', path: '/test/cases' });
    }
    if (loaded.reports && !errs.reports && !recentReports.value.length) {
      hints.push({ key: 'reports', icon: FileDoneOutlined, text: '暂无测试报告', action: '去执行用例', path: '/test/cases' });
    }
    return hints;
  });

  const passRate = computed(() => {
    const list = recentReports.value;
    if (!list.length) return null;
    const ok = list.filter(reportPassed).length;
    return Math.round((ok / list.length) * 100);
  });

  const passedCount = computed(() => {
    return recentReports.value.filter(reportPassed).length;
  });

  // 机器在线状态
  const machineStatus = computed(() => {
    const total = machines.value.length;
    const online = machines.value.filter(isMachineOnline).length;
    let color = 'neutral';
    let text = '分布式执行节点';
    if (total === 0) {
      text = '暂无机器';
    } else if (online === 0) {
      color = 'off';
      text = '全部离线';
    } else if (online < total) {
      color = 'busy';
      text = `${total - online} 台离线`;
    } else {
      color = 'ok';
      text = '全部在线';
    }
    return { total, online, color, text };
  });

  // 机器清单里 id 可能为空，用 IP:端口 区分
  const machineKey = (m: Machine) => m.id || `${m.ip}:${m.port}`;

  /** 本机：后端 is_local；旧清单没标记时，备注/主机名为「本机」也算 */
  function isDashboardLocal(m: Machine) {
    if (m.is_local) return true;
    return String(m.label || m.hostname || '').trim() === '本机';
  }

  // 本机单独占第一行并居中；其余按名称排，每行两台
  const localMachines = computed(() => {
    const list = machines.value;
    const marked = list.filter((m) => m.is_local);
    if (marked.length) return marked;
    return list.filter((m) => isDashboardLocal(m));
  });
  const remoteMachines = computed(() => {
    const localKeys = new Set(localMachines.value.map(machineKey));
    return machines.value
      .filter((m) => !localKeys.has(machineKey(m)))
      .sort((a, b) =>
        String(machineName(a) || '').localeCompare(String(machineName(b) || ''), 'zh', {
          numeric: true,
        }),
      );
  });

  // 失败的报告（最多 5 条，按时间倒序）
  const failedReports = computed(() => {
    return recentReports.value.filter((r) => !reportPassed(r)).slice(0, 5);
  });

  // 定时任务速览：启用中的计划（最多 5 条，按下次执行时间升序）
  const enabledSchedules = computed(() => {
    return schedules.value
      .filter((s) => s.enabled)
      .sort((a, b) => String(a.next_run_at).localeCompare(String(b.next_run_at)))
      .slice(0, 5);
  });

  const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];

  // 测试版本卡：平台展示顺序与测试参数页一致（颜色/徽标对齐该页）
  const DASH_PLATFORMS = [
    { value: 'platform_a', label: '平台A', mark: 'pf-a', markChar: 'A' },
    { value: 'platform_b', label: '平台B', mark: 'pf-b', markChar: 'B' },
    { value: 'platform_c', label: '平台C', mark: 'pf-c', markChar: 'C' },
    { value: 'platform_d', label: '平台D', mark: 'pf-d', markChar: 'D' },
  ];
  const platformRows = computed(() =>
    DASH_PLATFORMS.map((p) => {
      const version = planVersions.value[p.value] || '';
      const latest = latestVersions.value[p.value] || '';
      return { ...p, version, latest, stale: !!(version && latest && version !== latest) };
    }),
  );
  const stalePlatforms = computed(() => platformRows.value.filter((p) => p.stale));
  const staleText = computed(() =>
    stalePlatforms.value.map((p) => `${p.label} 最新版本为 ${p.latest}`).join('；'),
  );

  function specText(spec: any) {
    if (!spec || !spec.type) return '-';
    switch (spec.type) {
      case 'daily':
        return `每天 ${spec.time || ''}`.trim();
      case 'weekly':
        return (
          `每周${(spec.weekdays || []).map((d: number) => WEEKDAYS[(d % 7) - 1] || '?').join('')}` +
          (spec.time ? ` ${spec.time}` : '')
        ).trim();
      case 'monthly':
        return `${spec.day_of_month || '?'}日 ${spec.time || ''}`.trim();
      case 'interval':
        return `每 ${spec.interval_hours || 1}h`;
      default:
        return spec.type;
    }
  }
  function lastRunColor(s: string) {
    return ({ success: 'success', failed: 'error', running: 'processing' } as any)[s] || 'default';
  }
  function lastRunText(s: string) {
    return ({ success: '成功', failed: '失败', running: '运行中' } as any)[s] || s;
  }

  // 失败明细文本（失败 2 / 错误 1）
  function failDetail(s: any) {
    if (!s || typeof s !== 'object') return '未知';
    const parts: string[] = [];
    if (s.failed) parts.push(`失败 ${s.failed}`);
    if (s.error) parts.push(`错误 ${s.error}`);
    return parts.length ? parts.join(' / ') : '未知';
  }

  // 时间格式化（MM-DD HH:mm）
  function fmtTime(ts: number | string | undefined) {
    if (!ts) return '-';
    const d = new Date(typeof ts === 'number' ? ts * 1000 : ts);
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const h = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${m}-${day} ${h}:${min}`;
  }

  const ringStyle = computed(() => {
    const pct = passRate.value === null ? 0 : passRate.value;
    const color = pct >= 90 ? 'var(--hue-green)' : pct >= 60 ? 'var(--hue-orange)' : 'var(--hue-red)';
    return { background: `conic-gradient(${color} ${pct * 3.6}deg, var(--border-color) 0deg)` };
  });

  async function loadProxy() {
    try {
      const { data: st } = await http.get('/proxy/status');
      proxy.value = st || {};
    } catch {
      /* 忽略 */
    }
  }

  // 测试版本：当前环境测试参数里的各平台版本 + 最新版本（与测试参数页同源接口）
  async function loadTestVersions() {
    try {
      const { data } = await http.get('/plan/');
      const p = data.plan || {};
      const vers: Record<string, string> = {};
      for (const { value } of DASH_PLATFORMS) {
        vers[value] = (p[value] && p[value].version) || '';
      }
      planVersions.value = vers;
    } catch {
      /* 忽略 */
    }
    const latest: Record<string, string> = {};
    await Promise.all(
      DASH_PLATFORMS.map(async ({ value }) => {
        try {
          const { data } = await http.get('/env/versions', { params: { platform: value } });
          const vs: string[] = data.versions || [];
          if (vs.length) latest[value] = vs[0];
        } catch {
          /* 该平台无版本/接口不可用时留空 */
        }
      }),
    );
    latestVersions.value = latest;
  }

  async function loadReports() {
    try {
      const { data } = await http.get('/cases/history', { params: { limit: 20 } });
      recentReports.value = Array.isArray(data) ? data : [];
      errs.reports = false;
    } catch {
      // 已有数据时保留旧数据，只在从没拿到过时显示失败
      errs.reports = !recentReports.value.length;
    } finally {
      loaded.reports = true;
    }
  }

  async function loadMachines() {
    try {
      const res = await getMachinesList();
      // 响应体为 { data: Machine[], summary }，与 machines.vue/submit.vue 一致
      machines.value = res.data.data || [];
    } catch {
      /* 忽略 */
    }
  }

  async function loadSchedules() {
    try {
      const { data } = await getSchedules();
      schedules.value = Array.isArray(data?.schedules) ? data.schedules : [];
      errs.schedules = false;
    } catch {
      errs.schedules = !schedules.value.length;
    } finally {
      loaded.schedules = true;
    }
  }

  async function loadVersions() {
    try {
      const { data: platforms } = await http.get('/version-records/platforms');
      if (!Array.isArray(platforms)) return;

      // 并发请求所有平台的版本和详情
      const rows = await Promise.all(
        platforms.map(async (p) => {
          try {
            const { data: vers } = await http.get(`/version-records/${p}/versions`);
            const latest = Array.isArray(vers) && vers.length ? vers[0] : null;
            let passed: boolean | null = null;
            if (latest) {
              const { data: detail } = await http.get(`/version-records/${p}/${latest.version}`);
              passed = deriveVersionPassed(detail);
            }
            return { platform: p, version: latest?.version || '', passed };
          } catch {
            return { platform: p, version: '', passed: null };
          }
        })
      );
      versionOverview.value = rows;
    } catch {
      /* 忽略 */
    }
  }

  function deriveVersionPassed(detail: any): boolean | null {
    const cases = (detail && (detail.cases || detail.case_records)) || null;
    if (!cases) return null;
    const vals = Array.isArray(cases) ? cases : Object.values(cases);
    if (!vals.length) return null;
    return vals.every((c: any) => c && c.passed === true);
  }

  /** 返回指标卡依赖的那几个请求，首屏骨架等它们结束 */
  function refreshAll() {
    loadVersions(); // 版本概览也纳入刷新（之前只加载一次）
    loadSchedules(); // 定时任务速览
    loadTestVersions(); // 测试版本（环境版本 + 最新）
    return Promise.allSettled([loadProxy(), loadReports(), loadMachines()]);
  }

  // 页面不可见时暂停轮询，避免后台标签页持续打接口
  function startPolling() {
    if (timer) return;
    timer = setInterval(refreshAll, 10_000); // 4s → 10s
  }

  function stopPolling() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  function onVisibilityChange() {
    if (document.visibilityState === 'visible') {
      refreshAll(); // 切回来先立即刷一次
      startPolling();
    } else {
      stopPolling();
    }
  }

  onMounted(() => {
    tasksStore.start();
    refreshAll().then(() => (firstLoaded.value = true));
    setTimeout(() => (firstLoaded.value = true), 3000);
    startPolling();
    document.addEventListener('visibilitychange', onVisibilityChange);
  });
  onUnmounted(() => {
    tasksStore.stop();
    stopPolling();
    document.removeEventListener('visibilitychange', onVisibilityChange);
  });
</script>

<style scoped>
  .dash {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 16px;
  }

  .cards {
    display: grid;
    /* 机器在线卡（第 1 位）加宽容纳两列机器明细；测试版本卡（第 2 位）加宽容纳两列平台版本，其余统计卡收窄，行高保持一致 */
    grid-template-columns: 2fr 1.6fr 0.9fr 0.9fr 0.9fr;
    gap: 12px;
    align-items: stretch;
  }
  .stat-card {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 16px;
    border-radius: 4px;
    cursor: pointer;
    background: var(--bg-card);
    border: 1px solid var(--border-color);
    transition: border-color 0.15s, background 0.15s;
  }
  .stat-card:hover {
    border-color: var(--accent);
    background: var(--bg-hover);
  }
  .stat-icon {
    width: 46px;
    height: 46px;
    border-radius: 10px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .stat-icon.ok {
    background: rgba(var(--hue-green-rgb), 0.12);
    color: var(--hue-green-text);
  }
  .stat-icon.off {
    background: rgba(var(--hue-slate-rgb), 0.14);
    color: var(--text-muted);
  }
  .stat-icon.busy {
    background: rgba(var(--hue-orange-rgb), 0.12);
    color: var(--hue-orange-text);
  }
  .stat-icon.neutral {
    background: rgba(var(--accent-rgb), 0.12);
    color: var(--accent);
  }
  /* 绯红的强调色是红的，中性图标用灰蓝，免得空闲状态看着像告警 */
  html[data-app-theme='crimson'] .stat-icon.neutral {
    background: rgba(var(--hue-slate-rgb), 0.12);
    color: var(--hue-slate-text);
  }
  .stat-body {
    min-width: 0;
  }
  .stat-label {
    font-size: var(--vben-font-size-sm);
    color: var(--text-muted);
  }
  .stat-value {
    font-size: 22px;
    font-weight: 700;
    color: var(--text-primary);
    line-height: 1.3;
  }
  .stat-value .unit {
    font-size: var(--vben-font-size-sm);
    font-weight: 400;
    color: var(--text-muted);
  }
  .stat-sub {
    font-size: var(--vben-font-size-sm);
    color: var(--text-secondary);
  }
  /* 测试版本卡：左侧图标，右侧两列平台版本 */
  .version-card {
    gap: 12px;
    padding: 12px 14px;
  }
  .ver-body {
    flex: 1;
    min-width: 0;
  }
  .ver-cols {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 4px 10px;
    margin-top: 6px;
  }
  .ver-col {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    padding: 2px 6px;
    border-radius: 6px;
    border: 1px solid transparent;
    line-height: 20px;
    font-size: 12px;
    white-space: nowrap;
  }
  .ver-col .pf-mark {
    width: 18px;
    height: 18px;
    border-radius: 5px;
    font-size: 11px;
  }
  /* 平台徽标：与测试参数页（TestPlan.vue）一致，平台色来自全局 .pf-a ~ .pf-d */
  .pf-mark {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    color: #fff;
    background: rgb(var(--pf-rgb, var(--hue-slate-rgb)));
  }
  .ver-col-name {
    font-weight: 600;
    color: var(--text-secondary);
    flex-shrink: 0;
  }
  .ver-col-ver {
    margin-left: auto;
    font-weight: 600;
    color: var(--text-primary);
    overflow: hidden;
    text-overflow: ellipsis;
  }
  /* 与最新版本不一致：整行高亮 + 提示最新版本 */
  .ver-col.stale {
    background: rgba(var(--hue-orange-rgb), 0.1);
    border-color: rgba(var(--hue-orange-rgb), 0.45);
  }
  .ver-col.stale .ver-col-ver {
    color: var(--hue-orange-text);
  }
  /* 悬浮提示内的版本文本：保持可被 tooltip 捕获（display:inline 兜底） */
  .ver-col.stale :deep(.ant-tooltip) {
    z-index: 1050;
  }
  .ver-stale-tip {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-top: 6px;
    font-size: 12px;
    line-height: 16px;
    color: var(--hue-orange-text);
  }
  /* 机器在线卡：左侧统计，右侧机器明细（每行一台：备注 + 当前任务） */
  .machine-card {
    flex-direction: row;
    align-items: center;
    gap: 12px;
    padding: 12px 14px;
    min-width: 0;
    height: 100%;
  }
  .mc-head {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-shrink: 0;
  }
  .mc-head .stat-value {
    font-size: 20px;
  }
  /* 本机单独一行，落在两台测试机标签之间的空档正中，并与下一行空一行 */
  .mc-list {
    --mc-col-gap: 10px;
    display: flex;
    flex-direction: column;
    gap: 18px;
    flex: 1;
    min-width: 0;
    max-height: 96px;
    overflow-y: auto;
    border-left: 1px solid var(--border-color);
    padding-left: 12px;
  }
  .mc-local-row {
    display: flex;
    justify-content: center;
    align-items: center;
    width: 100%;
  }
  .mc-local-row.has-pair {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: var(--mc-col-gap);
  }
  .mc-half {
    display: flex;
    align-items: center;
    min-width: 0;
  }
  /* 隐形占位，宽度与对应测试机一致，用来把本机挤到两台机器的空档里 */
  .mc-ghost {
    visibility: hidden;
    flex: 0 0 auto;
    pointer-events: none;
  }
  .mc-ghost .mc-name,
  .mc-ghost .mc-tag {
    max-width: none;
  }
  .mc-bridge {
    flex: 1;
    min-width: 0;
    display: flex;
    justify-content: center;
    overflow: visible;
    /* 补上列间距的一半，使本机中心落在两台机器之间 */
    transform: translateX(calc(var(--mc-col-gap) / 2));
  }
  .mc-bridge .mc-item {
    width: max-content;
    max-width: none;
    flex-shrink: 0;
    overflow: visible;
  }
  .mc-bridge .mc-name,
  .mc-bridge .mc-tag {
    max-width: none;
    overflow: visible;
    text-overflow: unset;
  }
  .mc-rest {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: var(--mc-col-gap);
    row-gap: 3px;
  }
  .mc-item {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    line-height: 18px;
    font-size: 12px;
    white-space: nowrap;
  }
  .mc-name {
    font-size: 12px;
    font-weight: 600;
    color: var(--text-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 45%;
    flex-shrink: 0;
  }
  .mc-tag {
    font-size: 12px;
    margin: 0;
    height: 18px;
    line-height: 16px;
    padding: 0 6px;
    border-radius: 4px;
    max-width: 55%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .mc-offline {
    color: var(--text-muted);
    font-size: 12px;
  }
  .mc-empty {
    color: var(--text-muted);
    font-size: var(--vben-font-size-sm);
    text-align: center;
  }
  .ring {
    width: 52px;
    height: 52px;
    border-radius: 50%;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    position: relative;
  }
  .ring::after {
    content: '';
    position: absolute;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: var(--bg-card);
  }
  .ring-num {
    position: relative;
    z-index: 1;
    font-size: var(--vben-font-size-sm);
    font-weight: 700;
    color: var(--text-primary);
  }
  /* minmax(0, …)：带 scroll.y 的表格会把测得的列宽回写到表头，轨道若按内容撑开会无限变宽 */
  .mid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
  }
  .hdr {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .skeleton-card {
    min-height: 96px;
    cursor: default;
  }
  .skeleton-card :deep(.ant-skeleton) {
    width: 100%;
  }
  .mid > .ant-card {
    display: flex;
    flex-direction: column;
  }
  .mid > .ant-card > :deep(.ant-card-body) {
    flex: 1;
  }
  .empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    height: 100%;
    min-height: 120px;
    padding: 12px;
    color: var(--text-muted);
  }
  .muted {
    color: var(--text-muted);
  }
  .ver-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
    gap: 12px;
  }
  .ver-item {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 12px;
    border: 1px solid var(--border-color);
    border-radius: 8px;
  }
  .ver-platform {
    font-weight: 600;
    color: var(--accent);
  }
  .ver-ver {
    color: var(--text-secondary);
    font-size: var(--vben-font-size-base);
    margin-right: auto;
  }
  /* 结果列：横排迷你统计 */
  .mini-stats {
    display: inline-flex;
    gap: 10px;
    white-space: nowrap;
    font-size: 12px;
    color: var(--text-secondary);
  }
  .mini-stats .ms b {
    font-variant-numeric: tabular-nums;
  }
  .mini-stats .ms.passed b {
    color: var(--hue-green-text);
  }
  .mini-stats .ms.failed b {
    color: var(--hue-red-text);
  }
  .mini-stats .ms.skipped b {
    color: var(--hue-orange-text);
  }
  .pipe-sum {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    color: var(--text-secondary);
    font-size: 12px;
    font-weight: normal;
  }
  .pipe-sum b {
    font-variant-numeric: tabular-nums;
  }
  .pipe-sum .bad b {
    color: var(--hue-red-text);
  }
  .pipe-mini {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .pm-row {
    display: grid;
    grid-template-columns: 64px repeat(2, minmax(0, 1fr));
    gap: 8px;
    align-items: center;
  }
  .pm-pf {
    color: var(--text-primary);
    font-weight: 600;
    font-size: 13px;
  }
  .pm-cell {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    padding: 4px 8px;
    border: 1px solid var(--border-color);
    border-left: 3px solid rgba(var(--fg-rgb), 0.18);
    border-radius: 6px;
    font-size: 12px;
    color: var(--text-muted);
  }
  .pm-cell.link {
    cursor: pointer;
  }
  .pm-cell.link:hover {
    box-shadow: 0 0 0 2px rgba(var(--accent-rgb), 0.25);
  }
  .pm-cell.ok {
    border-left-color: var(--hue-green);
    color: var(--hue-green-text);
  }
  .pm-cell.bad {
    border-left-color: var(--hue-red);
    color: var(--hue-red-text);
  }
  .pm-cell.run {
    border-left-color: var(--hue-blue);
    color: var(--hue-blue-text);
  }
  .pm-env {
    color: var(--text-muted);
    font-family: var(--font-mono, monospace);
  }
  .pm-text {
    font-weight: 600;
    white-space: nowrap;
  }
  .pm-sub {
    min-width: 0;
    overflow: hidden;
    color: var(--text-secondary);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .mid:empty {
    display: none;
  }
  /* 网格里落单的最后一张卡占满整行，不留半边空白 */
  .mid > :last-child:nth-child(odd) {
    grid-column: 1 / -1;
  }
  .load-err {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    min-height: 80px;
    color: var(--hue-red-text);
  }
  .empty-strip {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 24px;
    padding: 8px 14px;
    border: 1px dashed var(--border-color);
    border-radius: 8px;
    color: var(--text-muted);
    font-size: var(--vben-font-size-sm);
  }
  .empty-hint {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .empty-hint__icon {
    color: var(--text-disabled);
  }
  .mc-link {
    padding: 0 4px;
    border-radius: 4px;
    cursor: pointer;
  }
  .mc-link:hover {
    background: rgba(var(--accent-rgb), 0.08);
  }
  .mc-link:hover .mc-name {
    color: var(--accent);
  }
  .ver-item.clickable {
    cursor: pointer;
    transition: border-color 0.15s;
  }
  .ver-item.clickable:hover {
    border-color: var(--accent);
  }
  .fail-card {
    border-left: 3px solid var(--error-color);
  }
  .fail-title {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-weight: 600;
    color: var(--hue-red-text);
  }
  /* 与失败徽标 status-badge.failed 的 ✗ 保持一致 */
  .fail-x {
    font-weight: 700;
    font-size: 14px;
    color: var(--hue-red-text);
    line-height: 1;
  }
  .fail-name {
    font-weight: 500;
  }
  /* 版本折叠面板 */
  .ver-collapse {
    background: var(--bg-card);
    border: 1px solid var(--border-color);
    border-radius: 4px;
  }
  .ver-collapse :deep(.ant-collapse-item) {
    border: none;
  }
  .ver-collapse :deep(.ant-collapse-header) {
    font-weight: 500;
    color: var(--text-primary);
  }
  /* 5 张卡在窄屏排两行：机器、版本各占一半，其余三张各占三分之一，不留空位 */
  @media (max-width: 1600px) {
    .cards {
      grid-template-columns: repeat(6, minmax(0, 1fr));
    }
    .cards > .stat-card {
      grid-column: span 2;
    }
    .cards > .machine-card,
    .cards > .version-card {
      grid-column: span 3;
    }
  }
  @media (max-width: 1100px) {
    .cards > .machine-card,
    .cards > .version-card {
      grid-column: span 6;
    }
    .mid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
