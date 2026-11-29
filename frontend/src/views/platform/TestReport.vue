<template>
  <div class="page">
    <a-card class="theme-card">
      <template #title>
        <span class="sec-title tint-indigo"><FileTextOutlined />测试报告</span>
      </template>
      <template #extra>
        <div class="hdr-tools">
          <a-input v-model:value="keyword" allow-clear size="small" placeholder="搜索任务名 / 任务 ID" class="kw" />
          <a-popover trigger="click" placement="bottomRight">
            <template #title>显示的列</template>
            <template #content>
              <a-checkbox-group v-model:value="visibleCols" class="col-opts">
                <a-checkbox v-for="c in COLUMN_OPTIONS" :key="c.key" :value="c.key">{{ c.label }}</a-checkbox>
              </a-checkbox-group>
              <div class="col-foot">
                <a-button type="link" size="small" @click="visibleCols = [...DEFAULT_COLS]">恢复默认</a-button>
              </div>
            </template>
            <a-button size="small"><SettingOutlined />列设置</a-button>
          </a-popover>
          <a-button :loading="loading" size="small" @click="load">刷新</a-button>
          <a-popconfirm title="清理 7 天前的报告和日志？" @confirm="clean">
            <a-button size="small" danger>清理过期</a-button>
          </a-popconfirm>
        </div>
      </template>

      <div class="quick-bar">
        <a-checkable-tag v-model:checked="quick.failedOnly" class="qt qt-red">
          仅失败<span class="qt-n">{{ counts.failed }}</span>
        </a-checkable-tag>
        <a-checkable-tag v-model:checked="quick.running" class="qt">
          运行中<span class="qt-n">{{ counts.running }}</span>
        </a-checkable-tag>
        <span class="qb-sep"></span>
        <a-checkable-tag :checked="quick.type === 'local'" class="qt" @change="toggle('type', 'local')">本地</a-checkable-tag>
        <a-checkable-tag :checked="quick.type === 'remote'" class="qt" @change="toggle('type', 'remote')">
          远程<span class="qt-n">{{ counts.remote }}</span>
        </a-checkable-tag>
        <span class="qb-sep"></span>
        <a-checkable-tag :checked="quick.source === 'manual'" class="qt" @change="toggle('source', 'manual')">手动</a-checkable-tag>
        <a-checkable-tag :checked="quick.source === 'scheduled'" class="qt" @change="toggle('source', 'scheduled')">
          定时<span class="qt-n">{{ counts.scheduled }}</span>
        </a-checkable-tag>
        <a-checkable-tag
          v-if="counts.auto"
          :checked="quick.source === 'auto_version'"
          class="qt"
          @change="toggle('source', 'auto_version')"
        >
          自动回归<span class="qt-n">{{ counts.auto }}</span>
        </a-checkable-tag>
        <span class="qb-sep"></span>
        <a-checkable-tag
          v-for="p in PLATFORMS"
          :key="p"
          :checked="quick.platforms.includes(p)"
          class="qt"
          @change="togglePlatform(p)"
        >
          <span class="qt-dot" :class="`pf-${p}`"></span>{{ platformName(p) }}
        </a-checkable-tag>
        <span class="qb-sep"></span>
        <a-select
          v-model:value="versionFilter"
          size="small"
          allow-clear
          show-search
          placeholder="版本"
          class="qb-select"
          :options="versionOptions"
        />
        <a-select
          v-model:value="statusFilter"
          size="small"
          allow-clear
          placeholder="任务状态"
          class="qb-select"
          :options="statusOptions"
        />
        <a-tag v-if="taskFilter" closable color="processing" @close.prevent="clearTaskFilter">
          任务 {{ shortId(taskFilter) }}
        </a-tag>
        <a v-if="anyFilter" class="qb-clear" @click="clearFilters">清除筛选</a>
        <span class="qb-grow"></span>
        <span class="muted small">共 {{ filteredReports.length }} 份</span>
      </div>

      <vxe-table
        :data="pageData"
        border
        resizable
        size="small"
        class="theme-table"
        auto-resize
        :row-config="{ keyField: 'file', isHover: true }"
      >
        <vxe-column field="case_name" title="测试任务名" min-width="220" show-overflow="tooltip">
          <template #default="{ row }">
            <a class="name-link" @click="openDetail(row)">{{ row.case_name }}</a>
          </template>
        </vxe-column>
        <vxe-column v-if="colOn('type')" field="task_type" title="类型" width="84">
          <template #default="{ row }">
            <span class="type-badge" :class="row.task_type">{{ row.task_type === 'remote' ? '远程' : '本地' }}</span>
          </template>
        </vxe-column>
        <vxe-column v-if="colOn('platform')" field="platform" title="平台" width="80">
          <template #default="{ row }">
            <span v-if="row.platform">{{ platformName(row.platform) }}</span>
            <span v-else class="muted">-</span>
          </template>
        </vxe-column>
        <vxe-column v-if="colOn('version')" field="version" title="版本" width="104" show-overflow="tooltip">
          <template #default="{ row }">
            <span class="col-num">{{ row.version || '-' }}</span>
          </template>
        </vxe-column>
        <vxe-column v-if="colOn('machine')" field="machine" title="执行机" width="124" show-overflow="tooltip">
          <template #default="{ row }">
            <span class="col-num">{{ row.task_type === 'remote' ? row.machine || '-' : '本机' }}</span>
          </template>
        </vxe-column>
        <vxe-column v-if="colOn('source')" field="source" title="来源" width="72">
          <template #default="{ row }">{{ sourceText(row) }}</template>
        </vxe-column>
        <vxe-column v-if="colOn('status')" field="status" title="状态" width="86">
          <template #default="{ row }">
            <a-tag :color="statusColor(rowStatus(row))" :title="row.error || undefined" class="m-0">
              {{ statusText(rowStatus(row)) }}
            </a-tag>
          </template>
        </vxe-column>
        <vxe-column v-if="colOn('time')" field="started" title="开始 → 结束 · 耗时" width="196">
          <template #default="{ row }">
            <div class="time-cell" :title="timeTitle(row)">
              <div>{{ fmtTime(row.started) }}</div>
              <div class="muted small">→ {{ endText(row) }} · {{ row.running ? '执行中' : durText(row.duration) }}</div>
            </div>
          </template>
        </vxe-column>
        <vxe-column v-if="colOn('result')" field="result" title="结果 / 通过率" min-width="210">
          <template #default="{ row }">
            <span v-if="row.running" class="muted">执行中…</span>
            <span v-else-if="!totalOf(row)" class="muted">无数据</span>
            <div v-else class="mini" :title="resultTitle(row)">
              <div class="mini-top">
                <div class="mini-bar">
                  <span
                    v-for="seg in resultSegments(row)"
                    :key="seg.key"
                    class="seg"
                    :class="seg.key"
                    :style="{ width: seg.pct + '%' }"
                  ></span>
                </div>
                <span class="mini-rate" :class="rateCls(row)">{{ rateText(row) }}</span>
              </div>
              <div class="mini-legend">
                <span v-for="seg in resultSegments(row)" :key="seg.key" class="lg" :class="seg.key">{{ seg.text }}</span>
              </div>
            </div>
          </template>
        </vxe-column>
        <vxe-column v-if="colOn('count')" field="tests_count" title="用例数" width="70">
          <template #default="{ row }">
            <span class="col-num">{{ row.tests_count ?? '-' }}</span>
          </template>
        </vxe-column>
        <vxe-column title="操作" width="152">
          <template #default="{ row }">
            <a-space :size="6">
              <a-button size="small" type="primary" @click="openDetail(row)">报告</a-button>
              <a-dropdown trigger="click">
                <a-button size="small">更多 <DownOutlined /></a-button>
                <template #overlay>
                  <a-menu @click="({ key }) => onMore(String(key), row)">
                    <a-menu-item key="log"><FileSearchOutlined /> 日志</a-menu-item>
                    <a-menu-item key="video" :disabled="videoDisabled(row)"><VideoCameraOutlined /> 录屏</a-menu-item>
                    <a-menu-divider />
                    <a-menu-item key="task" :disabled="!row.task_id"><ProfileOutlined /> 任务详情</a-menu-item>
                    <a-menu-item key="version" :disabled="!row.platform || !row.version">
                      <HistoryOutlined /> 版本测试记录
                    </a-menu-item>
                    <a-menu-item key="rerun" :disabled="!failCount(row)">
                      <RedoOutlined /> 重跑失败用例<span v-if="failCount(row)">（{{ failCount(row) }}）</span>
                    </a-menu-item>
                  </a-menu>
                </template>
              </a-dropdown>
            </a-space>
          </template>
        </vxe-column>
      </vxe-table>

      <div v-if="!reports.length" class="muted pad">
        暂无测试报告，请先在「测试执行 → 执行用例」中运行本地任务，或在「环境准备 → 机器管理」中下发远程任务。
      </div>
      <div v-else-if="!filteredReports.length" class="muted pad">没有符合筛选条件的报告</div>
      <div v-else class="pagination-bar">
        <a-pagination
          v-model:current="page"
          v-model:page-size="pageSize"
          :total="filteredReports.length"
          :page-size-options="['10', '20', '50']"
          show-size-changer
          show-quick-jumper
          show-total
          size="small"
        />
      </div>
    </a-card>

    <a-drawer v-model:open="detailVisible" :title="detailTitle" width="60%">
      <template #extra>
        <a-space v-if="detailRow">
          <a-button size="small" :disabled="!detailRow.task_id" @click="goTask(detailRow)">
            <ProfileOutlined />任务详情
          </a-button>
          <a-button v-if="detailRow.platform && detailRow.version" size="small" @click="goVersion(detailRow)">
            <HistoryOutlined />版本测试记录
          </a-button>
        </a-space>
      </template>
      <ReportDetail :detail="detail">
        <template #actions>
          <a-button
            v-if="detailRow"
            size="small"
            type="primary"
            ghost
            :disabled="!detailFailed.length"
            @click="rerunFailed(detailRow, detail)"
          >
            <RedoOutlined />重跑失败用例<span v-if="detailFailed.length">（{{ detailFailed.length }}）</span>
          </a-button>
        </template>
      </ReportDetail>
    </a-drawer>

    <a-drawer v-model:open="logVisible" :title="logTitle" width="60%">
      <LogViewer :text="logContent" height="calc(100vh - 150px)" :placeholder="logLoading ? '加载中…' : '（无日志）'" />
    </a-drawer>

    <a-drawer v-model:open="videoVisible" :title="videoTitle" width="50%">
      <div v-if="videos.length === 0" class="muted pad">暂无录屏文件</div>
      <div v-for="(v, i) in videos" :key="i" class="video-item">
        <div class="video-name">🎬 {{ v.name }}</div>
        <div class="video-meta">{{ fmtSize(v.size) }} · {{ fmtTime(v.mtime) }}</div>
        <video :src="v.url" controls preload="metadata" class="video-preview" @error="hideBroken">
          您的浏览器不支持视频播放，<a :href="v.url" download>下载</a>
        </video>
      </div>
    </a-drawer>
  </div>
</template>

<script lang="ts" setup>
  defineOptions({ name: 'TestReport' });
  import { ref, reactive, computed, onMounted, watch } from 'vue';
  import { useRoute, useRouter } from 'vue-router';
  import {
    FileTextOutlined,
    DownOutlined,
    SettingOutlined,
    FileSearchOutlined,
    VideoCameraOutlined,
    ProfileOutlined,
    HistoryOutlined,
    RedoOutlined,
  } from '@ant-design/icons-vue';
  import { message } from 'ant-design-vue';
  import http from '@/api/platform/http';
  import ReportDetail from './components/ReportDetail.vue';
  import LogViewer from './components/LogViewer.vue';
  import { fetchReport, failedNodeids, rerunCases } from './components/reportDetail';
  import type { ReportData, ReportSource } from './components/reportDetail';
  import {
    PLATFORMS,
    PLATFORM_OPTIONS,
    platformName,
    fmtTime,
    fmtDuration,
    statusText,
    statusColor,
  } from './settings/common';

  const route = useRoute();
  const router = useRouter();

  const reports = ref<any[]>([]);
  const loading = ref(false);
  const keyword = ref('');

  // ── 快捷筛选 ─────────────────────────────────────────────────
  const quick = reactive({
    failedOnly: false,
    running: false,
    type: '' as '' | 'local' | 'remote',
    source: '' as '' | 'manual' | 'scheduled' | 'auto_version',
    platforms: [] as string[],
  });
  const versionFilter = ref<string>();
  const statusFilter = ref<string>();
  const taskFilter = ref('');

  function toggle(field: 'type' | 'source', value: string) {
    (quick as any)[field] = (quick as any)[field] === value ? '' : value;
  }
  function togglePlatform(p: string) {
    const i = quick.platforms.indexOf(p);
    if (i >= 0) quick.platforms.splice(i, 1);
    else quick.platforms.push(p);
  }

  const anyFilter = computed(
    () =>
      !!keyword.value.trim() ||
      quick.failedOnly ||
      quick.running ||
      !!quick.type ||
      !!quick.source ||
      quick.platforms.length > 0 ||
      !!versionFilter.value ||
      !!statusFilter.value ||
      !!taskFilter.value,
  );

  function clearFilters() {
    keyword.value = '';
    quick.failedOnly = false;
    quick.running = false;
    quick.type = '';
    quick.source = '';
    quick.platforms = [];
    versionFilter.value = undefined;
    statusFilter.value = undefined;
    if (taskFilter.value) clearTaskFilter();
  }

  function clearTaskFilter() {
    taskFilter.value = '';
    if (route.query.task) {
      const { task: _task, ...query } = route.query;
      router.replace({ query });
    }
  }

  // ── 列设置（记在 localStorage）────────────────────────────────
  const COLUMN_OPTIONS = [
    { key: 'type', label: '任务类型' },
    { key: 'platform', label: '平台' },
    { key: 'version', label: '版本' },
    { key: 'machine', label: '执行机' },
    { key: 'source', label: '任务来源' },
    { key: 'status', label: '任务状态' },
    { key: 'time', label: '开始 / 结束 / 耗时' },
    { key: 'result', label: '结果 / 通过率' },
    { key: 'count', label: '用例数' },
  ];
  const DEFAULT_COLS = ['type', 'platform', 'version', 'source', 'status', 'time', 'result', 'count'];
  const COLS_KEY = 'at-web.report.columns';

  function loadCols(): string[] {
    try {
      const saved = JSON.parse(localStorage.getItem(COLS_KEY) || 'null');
      if (Array.isArray(saved)) return saved.filter((k) => COLUMN_OPTIONS.some((c) => c.key === k));
    } catch {
      /* 存储损坏时用默认列 */
    }
    return [...DEFAULT_COLS];
  }
  const visibleCols = ref<string[]>(loadCols());
  watch(visibleCols, (v) => localStorage.setItem(COLS_KEY, JSON.stringify(v)), { deep: true });
  const colOn = (k: string) => visibleCols.value.includes(k);

  // ── 行的派生字段 ─────────────────────────────────────────────
  function passed(row: any) {
    const s = row.summary || {};
    return !s.failed && !s.error;
  }
  /** 本地报告没有 status 字段，按结果摘要推导；远程直接用索引里的 status */
  function rowStatus(row: any): string {
    return row.status || (passed(row) ? 'success' : 'failed');
  }
  function isRunning(row: any) {
    return row.status === 'running' || row.status === 'pending';
  }
  function isFailedRow(row: any) {
    return !isRunning(row) && (!passed(row) || row.status === 'failed');
  }
  function failCount(row: any) {
    const s = row.summary || {};
    return (s.failed || 0) + (s.error || 0);
  }
  function sourceKey(row: any) {
    return row.source === 'scheduled' || row.source === 'auto_version' ? row.source : 'manual';
  }
  function sourceText(row: any) {
    return { scheduled: '定时', auto_version: '自动回归', manual: '手动' }[sourceKey(row)];
  }
  function totalOf(row: any) {
    const s = row.summary || {};
    return s.total ?? row.tests_count ?? 0;
  }
  function rateText(row: any) {
    const total = totalOf(row);
    if (!total) return '-';
    return `${((((row.summary || {}).passed || 0) / total) * 100).toFixed(1)}%`;
  }
  function rateCls(row: any) {
    const total = totalOf(row);
    if (!total) return '';
    const rate = ((row.summary || {}).passed || 0) / total;
    if (rate >= 0.99) return 'rate-pass';
    if (rate >= 0.5) return 'rate-warn';
    return 'rate-fail';
  }
  /** 结果迷你条：通过 / 失败 / 错误 / 跳过 按占比分段 */
  function resultSegments(row: any) {
    const s = row.summary || {};
    const total = totalOf(row) || 1;
    const segs: Array<{ key: string; text: string; pct: number }> = [];
    const push = (key: string, label: string) => {
      if (s[key]) segs.push({ key, text: `${label} ${s[key]}`, pct: (s[key] / total) * 100 });
    };
    push('passed', '通过');
    push('failed', '失败');
    push('error', '错误');
    push('skipped', '跳过');
    return segs;
  }
  function resultTitle(row: any) {
    return `${resultSegments(row).map((s) => s.text).join(' / ')} · 通过率 ${rateText(row)}`;
  }
  function durText(d?: number) {
    return d && d > 0 ? fmtDuration(d) : '-';
  }
  function endText(row: any) {
    if (row.running) return '…';
    if (!row.created) return '-';
    const start = fmtTime(row.started);
    const end = fmtTime(row.created);
    return start.slice(0, 10) === end.slice(0, 10) ? end.slice(11) : end;
  }
  function timeTitle(row: any) {
    return `开始 ${fmtTime(row.started)}\n结束 ${row.running ? '执行中' : fmtTime(row.created)}\n耗时 ${durText(row.duration)}`;
  }
  function shortId(id: string) {
    return id.length > 16 ? `${id.slice(0, 12)}…` : id;
  }
  function videoDisabled(row: any) {
    return !row.task_id || row.status === 'running' || row.status === 'pending';
  }
  function hideBroken(e: Event) {
    (e.target as HTMLElement).style.display = 'none';
  }

  const counts = computed(() => {
    const c = { failed: 0, running: 0, remote: 0, scheduled: 0, auto: 0 };
    for (const r of reports.value) {
      if (isFailedRow(r)) c.failed++;
      if (isRunning(r)) c.running++;
      if (r.task_type === 'remote') c.remote++;
      if (r.source === 'scheduled') c.scheduled++;
      if (r.source === 'auto_version') c.auto++;
    }
    return c;
  });

  const versionOptions = computed(() => {
    const set = new Set<string>();
    for (const r of reports.value) {
      if (r.version && (!quick.platforms.length || quick.platforms.includes(r.platform))) set.add(r.version);
    }
    return [...set]
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
      .map((v) => ({ value: v, label: v }));
  });

  const statusOptions = computed(() => {
    const set = new Set<string>(reports.value.map(rowStatus));
    return [...set].map((s) => ({ value: s, label: statusText(s) }));
  });

  const filteredReports = computed(() => {
    const kw = keyword.value.trim().toLowerCase();
    return reports.value.filter((r) => {
      if (taskFilter.value && r.task_id !== taskFilter.value) return false;
      if (kw && !(r.case_name || '').toLowerCase().includes(kw) && !(r.task_id || '').toLowerCase().includes(kw)) {
        return false;
      }
      if (quick.failedOnly && !isFailedRow(r)) return false;
      if (quick.running && !isRunning(r)) return false;
      if (quick.type && r.task_type !== quick.type) return false;
      if (quick.source && sourceKey(r) !== quick.source) return false;
      if (quick.platforms.length && !quick.platforms.includes(r.platform)) return false;
      if (versionFilter.value && r.version !== versionFilter.value) return false;
      if (statusFilter.value && rowStatus(r) !== statusFilter.value) return false;
      return true;
    });
  });

  const page = ref(1);
  const pageSize = ref(10);
  const pageData = computed(() => {
    const start = (page.value - 1) * pageSize.value;
    return filteredReports.value.slice(start, start + pageSize.value);
  });
  watch([keyword, quick, versionFilter, statusFilter, taskFilter, pageSize], () => {
    page.value = 1;
  });

  // ── 平台 / 版本解析（报告里缺这两个字段时从文件名和 task_name 推）──────
  const VER_RE = /^\d+\.\d+\.\d+(\.\d+)?$/;
  function toPlatform(tok: string) {
    if ((PLATFORMS as string[]).includes(tok)) return tok;
    return PLATFORM_OPTIONS.find((o) => o.label === tok)?.value || '';
  }
  /** 本地批量执行的结果文件是 batch_<平台>_<YYYYmmdd_HHMMSS>.json，task_name 形如 batch:platform_a:1.4.2 */
  function parseName(name: string, file = ''): { platform: string; version: string } {
    const tokens = (name || '').split(/[-:+/\s]+/).filter(Boolean);
    const fm = /^batch_(.+?)_\d{8}_\d{6}\.json$/.exec(file);
    const platform = (fm && toPlatform(fm[1])) || tokens.map(toPlatform).find(Boolean) || '';
    let version = '';
    const at = platform ? tokens.findIndex((t) => toPlatform(t) === platform) : -1;
    if (at >= 0 && VER_RE.test(tokens[at + 1] || '')) version = tokens[at + 1];
    if (!version) version = tokens.find((t) => VER_RE.test(t)) || '';
    return { platform, version };
  }

  async function load() {
    loading.value = true;
    try {
      const [localRes, remoteRes] = await Promise.all([
        http.get('/cases/history', { params: { limit: 50 } }).catch(() => ({ data: [] })),
        http.get('/tasks/remote-list').catch(() => ({ data: [] })),
      ]);
      const local: any[] = Array.isArray(localRes.data) ? localRes.data : [];
      const remoteEntries: any[] = Array.isArray(remoteRes.data) ? remoteRes.data : [];

      // 远程任务的结果文件也落在本机报告目录：按结果文件 / 任务 ID 归到远程条目下，不重复列出
      const byFile = new Map(local.map((r) => [r.file, r]));
      const byTask = new Map(local.filter((r) => r.task_id).map((r) => [r.task_id, r]));
      const merged = new Set<string>();

      const remote = remoteEntries.map((e) => {
        const hist = (e.result_file && byFile.get(e.result_file)) || byTask.get(e.task_id);
        if (hist) merged.add(hist.file);
        const running = !e.status || e.status === 'running' || e.status === 'pending';
        const label =
          e.name && e.name !== `remote:${e.machine}`
            ? e.name
            : `${e.platform ? platformName(e.platform) + ' · ' : ''}${e.case_count ?? '-'} 用例`;
        const failed = Array.isArray(e.failed_cases) ? e.failed_cases : hist?.failed_cases;
        return {
          file: `remote:${e.task_id}`,
          result_file: e.result_file || hist?.file || '',
          log_file: hist?.log_file || null,
          task_id: e.task_id,
          task_type: 'remote' as const,
          machine: e.machine || '',
          case_name: label,
          task_name: label,
          platform: e.platform || hist?.platform || '',
          version: e.version || hist?.version || '',
          source: e.source || 'manual',
          status: e.status || 'pending',
          error: e.error || '',
          started: e.created_at || 0,
          created: e.finished_at || e.created_at || 0,
          duration: running ? 0 : e.duration || hist?.duration || 0,
          tests_count: running ? null : e.tests_count ?? hist?.tests_count ?? null,
          summary: running ? {} : e.summary || hist?.summary || {},
          failed_cases: Array.isArray(failed) ? failed : [],
          running,
        };
      });

      const rows = [
        ...local
          .filter((r) => !merged.has(r.file))
          .map((r) => {
            const parsed = parseName(r.task_name || '', r.file || '');
            return {
              ...r,
              task_type: 'local',
              machine: '',
              source: 'manual',
              platform: r.platform || parsed.platform,
              version: r.version || parsed.version,
              started: r.started ?? (r.created ? r.created - (r.duration || 0) : 0),
            };
          }),
        ...remote,
      ].sort((a, b) => (b.created || b.started || 0) - (a.created || a.started || 0));
      reports.value = rows;
    } catch {
      message.error('加载报告列表失败');
    } finally {
      loading.value = false;
    }
  }

  // ── 报告详情 ─────────────────────────────────────────────────
  const detailVisible = ref(false);
  const detail = ref<ReportData | null>(null);
  const detailTitle = ref('');
  const detailRow = ref<any>(null);
  const detailFailed = computed(() => failedNodeids(detail.value));
  let detailSeq = 0;

  function sourceOf(row: any): ReportSource {
    return { remote: row.task_type === 'remote', taskId: row.task_id, file: row.file };
  }

  async function openDetail(row: any) {
    const seq = ++detailSeq;
    detailRow.value = row;
    detailTitle.value = `${row.case_name} · ${fmtTime(row.created)}`;
    detail.value = null;
    detailVisible.value = true;
    try {
      const data = await fetchReport(sourceOf(row));
      if (seq !== detailSeq) return;
      if (!data) {
        message.warning('该任务无结果报告文件');
        detailVisible.value = false;
        return;
      }
      detail.value = data;
    } catch {
      if (seq !== detailSeq) return;
      message.error('加载报告详情失败');
      detailVisible.value = false;
    }
  }

  function goTask(row: any) {
    if (!row.task_id) return;
    if (row.task_type === 'remote') router.push(`/test/monitor/${row.task_id}`);
    else router.push({ path: '/test/monitor', query: { mode: 'local', focus: row.task_id } });
  }

  function goVersion(row: any) {
    router.push({ path: '/test/versions', query: { platform: row.platform, version: row.version } });
  }

  /** 带着失败 / 出错用例跳到执行用例并预选 */
  async function rerunFailed(row: any, report?: ReportData | null) {
    let cases = failedNodeids(report);
    if (!cases.length && !report) {
      const hide = message.loading('正在读取失败用例…', 0);
      try {
        cases = failedNodeids(await fetchReport(sourceOf(row)));
      } catch {
        if (row.failed_cases?.length) {
          cases = row.failed_cases;
          message.warning('读取完整报告失败，按任务索引里记录的失败用例（最多 20 个）带入');
        } else {
          message.error('读取报告失败');
          return;
        }
      } finally {
        hide();
      }
    }
    if (!cases.length) {
      message.info('该报告没有失败用例');
      return;
    }
    const remote = row.task_type === 'remote';
    rerunCases(router, {
      platform: row.platform || undefined,
      cases,
      machine: remote ? row.machine || undefined : undefined,
      mode: remote ? 'remote' : 'local',
      source: `测试报告「${row.case_name}」的失败用例`,
    });
  }

  function onMore(key: string, row: any) {
    if (key === 'log') openLog(row);
    else if (key === 'video') openVideos(row);
    else if (key === 'task') goTask(row);
    else if (key === 'version') goVersion(row);
    else if (key === 'rerun') rerunFailed(row);
  }

  // ── 日志 ─────────────────────────────────────────────────────
  const logVisible = ref(false);
  const logContent = ref('');
  const logTitle = ref('');
  const logLoading = ref(false);

  async function readLogFile(name: string) {
    const { data } = await http.get(`/cases/log/${name}`, { responseType: 'text' });
    return typeof data === 'string' ? data : JSON.stringify(data);
  }

  /** 远程任务日志：接口按行增量返回 {lines, offset, total, finished}，拉全量 */
  async function readTaskLog(taskId: string) {
    let offset = 0;
    const lines: string[] = [];
    for (let i = 0; i < 200; i++) {
      const { data } = await http.get(`/tasks/${taskId}/log`, { params: { offset, limit: 2000 } });
      if (Array.isArray(data?.lines) && data.lines.length) lines.push(...data.lines);
      const next = data?.offset ?? offset + (data?.lines?.length || 0);
      if (!data?.lines?.length || data.finished || next <= offset) break;
      offset = next;
    }
    return lines.join('\n');
  }

  async function openLog(row: any) {
    const remote = row.task_type === 'remote';
    if (!remote && !row.log_file) {
      message.info('该报告无关联日志文件');
      return;
    }
    logTitle.value = `日志 · ${row.case_name}`;
    logContent.value = '';
    logVisible.value = true;
    logLoading.value = true;
    try {
      let text = remote ? await readTaskLog(row.task_id) : '';
      // 远程任务的实时日志只在服务进程内存里，服务重启后改读结果日志文件
      if (!text && row.log_file) text = await readLogFile(row.log_file);
      logContent.value = text || '（无日志）';
    } catch {
      logContent.value = '加载日志失败';
    } finally {
      logLoading.value = false;
    }
  }

  // ── 录屏 ─────────────────────────────────────────────────────
  const videoVisible = ref(false);
  const videoTitle = ref('');
  const videos = ref<any[]>([]);

  async function openVideos(row: any) {
    const tid = row.task_id;
    if (!tid) {
      message.info('该报告无关联录屏');
      return;
    }
    videoTitle.value = `录屏 · ${row.case_name}`;
    videos.value = [];
    videoVisible.value = true;
    try {
      const { data } = await http.get(`/cases/videos/${tid}`);
      videos.value = Array.isArray(data) ? data : [];
    } catch {
      message.error('加载录屏列表失败');
    }
  }

  function fmtSize(bytes: number) {
    if (!bytes) return '0 B';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / 1024 / 1024).toFixed(1) + ' MB';
  }

  async function clean() {
    try {
      const { data } = await http.post('/cases/clean', { keep_days: 7 });
      message.success(`已清理 ${data?.removed ?? 0} 个过期文件`);
      await load();
    } catch {
      message.error('清理失败');
    }
  }

  // ── 深链：?open=<file|task_id>、?task=<taskId> ────────────────
  function queryStr(key: string) {
    const raw = route.query[key];
    const value = Array.isArray(raw) ? raw[0] : raw;
    return value ? String(value) : '';
  }

  async function openFromRoute() {
    const key = queryStr('open');
    if (!key) return;
    const row = reports.value.find(
      (r) => r.file === key || r.result_file === key || r.task_id === key || r.file === `remote:${key}`,
    );
    if (row) {
      await openDetail(row);
      return;
    }
    if (key.endsWith('.json')) {
      await openDetail({ file: key, case_name: '测试报告', created: '', task_type: 'local' });
      return;
    }
    const taskId = key.startsWith('remote:') ? key.slice('remote:'.length) : key;
    if (!taskId) return;
    await openDetail({ file: `remote:${taskId}`, task_id: taskId, case_name: '测试报告', created: '', task_type: 'remote' });
  }

  async function openFromTask() {
    const tid = queryStr('task');
    if (!tid) return;
    const rows = reports.value.filter((r) => r.task_id === tid);
    if (rows.length > 1) {
      taskFilter.value = tid;
      message.info(`该任务按平台生成了 ${rows.length} 份报告，已筛出`);
    }
    if (rows.length) {
      await openDetail(rows[0]);
      return;
    }
    if (tid.startsWith('task_')) {
      await openDetail({ file: `remote:${tid}`, task_id: tid, case_name: '测试报告', created: '', task_type: 'remote' });
      return;
    }
    message.warning('没有找到该任务的报告（任务可能还没结束，或报告已被清理）');
  }

  onMounted(async () => {
    await load();
    if (queryStr('task')) await openFromTask();
    else await openFromRoute();
  });

  watch(
    () => route.query.open,
    () => openFromRoute(),
  );
  watch(
    () => route.query.task,
    (v, old) => {
      if (v && v !== old) openFromTask();
    },
  );
</script>

<style lang="less" scoped>
  @import './settings/layout.less';

  .hdr-tools {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  .kw {
    width: 200px;
  }

  .hdr-tools :deep(input),
  .quick-bar :deep(input) {
    min-width: 0;
  }

  .col-opts {
    display: grid;
    grid-template-columns: repeat(2, minmax(120px, auto));
    gap: 6px 12px;
  }

  .col-foot {
    margin-top: 8px;
    padding-top: 6px;
    border-top: 1px solid var(--border-color);
    text-align: right;
  }

  .quick-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    margin-bottom: 12px;
  }

  .qt {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    margin: 0;
    padding: 1px 10px;
    border: 1px solid var(--border-color);
    border-radius: 12px;
    color: var(--text-secondary);
    line-height: 20px;

    &:hover {
      color: var(--accent);
    }

    &.ant-tag-checkable-checked {
      border-color: var(--accent);
      background: rgba(var(--accent-rgb), 0.12);
      color: var(--accent);
    }

    &.qt-red.ant-tag-checkable-checked {
      border-color: rgba(var(--hue-red-rgb), 0.5);
      background: rgba(var(--hue-red-rgb), 0.12);
      color: var(--hue-red-text);
    }
  }

  .qt-n {
    color: var(--text-muted);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }

  .qt-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: rgb(var(--pf-rgb, var(--hue-slate-rgb)));
  }

  .qb-sep {
    width: 1px;
    height: 14px;
    margin: 0 4px;
    background: var(--border-color);
  }

  .qb-select {
    width: 120px;
  }

  .qb-clear {
    margin-left: 4px;
    font-size: 12px;
  }

  .qb-grow {
    flex: 1;
  }

  .muted {
    color: var(--text-muted);
  }

  .pad {
    padding: 12px;
  }

  /* vxe 表格自带浅色配色，不跟随站点主题；暗色主题下正文和按钮会落在白底上看不清 */
  .theme-table {
    --vxe-ui-layout-background-color: var(--bg-card);
    --vxe-ui-font-color: var(--text-primary);
    --vxe-ui-font-darken-color: var(--text-primary);
    --vxe-ui-font-lighten-color: var(--text-secondary);
    --vxe-ui-table-header-background-color: var(--bg-card-alt);
    --vxe-ui-table-header-font-color: var(--text-secondary);
    --vxe-ui-table-border-color: var(--border-color);
    --vxe-ui-table-row-hover-background-color: rgba(var(--accent-rgb), 0.06);
    --vxe-ui-table-row-striped-background-color: var(--bg-card-alt);
    --vxe-ui-table-row-current-background-color: rgba(var(--accent-rgb), 0.1);
    --vxe-ui-table-row-hover-current-background-color: rgba(var(--accent-rgb), 0.12);
  }

  .name-link {
    color: var(--text-primary);

    &:hover {
      color: var(--accent);
    }
  }

  /* 数值列：次要文字色 + 等宽数字 */
  .col-num {
    color: var(--text-secondary);
    font-variant-numeric: tabular-nums;
  }

  .type-badge {
    display: inline-block;
    padding: 1px 8px;
    border: 1px solid;
    border-radius: 10px;
    font-size: 12px;
    line-height: 18px;

    &.local {
      border-color: rgba(var(--hue-blue-rgb), 0.35);
      background: rgba(var(--hue-blue-rgb), 0.08);
      color: var(--hue-blue-text);
    }

    &.remote {
      border-color: rgba(var(--hue-violet-rgb), 0.35);
      background: rgba(var(--hue-violet-rgb), 0.08);
      color: var(--hue-violet-text);
    }
  }

  .time-cell {
    font-variant-numeric: tabular-nums;
    line-height: 1.5;
  }

  .mini {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }

  .mini-top {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .mini-bar {
    display: flex;
    flex: 1;
    height: 6px;
    overflow: hidden;
    border-radius: 3px;
    background: rgba(var(--fg-rgb), 0.08);

    .seg {
      height: 100%;

      &.passed {
        background: var(--hue-green);
      }

      &.failed {
        background: var(--hue-red);
      }

      &.error {
        background: rgba(var(--hue-red-rgb), 0.55);
      }

      &.skipped {
        background: var(--hue-orange);
      }
    }
  }

  .mini-rate {
    min-width: 46px;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    text-align: right;
  }

  .mini-legend {
    display: flex;
    flex-wrap: wrap;
    gap: 0 8px;
    font-size: 12px;

    .lg::before {
      content: '';
      display: inline-block;
      width: 6px;
      height: 6px;
      margin-right: 4px;
      border-radius: 50%;
      vertical-align: 1px;
      background: currentcolor;
    }

    .passed {
      color: var(--hue-green-text);
    }

    .failed,
    .error {
      color: var(--hue-red-text);
    }

    .skipped {
      color: var(--hue-orange-text);
    }
  }

  .rate-pass {
    color: var(--hue-green-text);
    font-weight: 600;
  }

  .rate-warn {
    color: var(--hue-orange-text);
    font-weight: 600;
  }

  .rate-fail {
    color: var(--hue-red-text);
    font-weight: 600;
  }

  .pagination-bar {
    display: flex;
    justify-content: flex-end;
    padding-top: 12px;
  }

  .video-item {
    margin-bottom: 20px;
    padding: 12px;
    border-radius: 8px;
    background: var(--bg-card-alt);
  }

  .video-name {
    margin-bottom: 4px;
    font-size: var(--vben-font-size-lg);
    font-weight: 600;
  }

  .video-meta {
    margin-bottom: 8px;
    color: var(--text-muted);
    font-size: var(--vben-font-size-sm);
  }

  .video-preview {
    width: 100%;
    max-height: 480px;
    border-radius: 4px;
    background: rgba(var(--fg-rgb), 0.85);
  }
</style>
