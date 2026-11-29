<template>
  <div class="page">
    <a-card class="theme-card">
      <template #title>
        <span class="sec-title tint-blue"><UnorderedListOutlined />任务记录</span>
      </template>
      <template #extra>
        <a-space :size="12">
          <a-checkbox v-model:checked="autoRefresh">自动刷新 (3s)</a-checkbox>
          <a-button :loading="loading" size="small" @click="refresh"><ReloadOutlined />刷新</a-button>
        </a-space>
      </template>

      <div class="mode-row">
        <SegTabs :value="mode" :options="modeOptions" @update:value="(v: string) => (mode = v as Mode)" />
        <span class="hint">
          {{ mode === 'local' ? '本机（控制台所在机器）执行的任务记录' : '本控制台提交 / 定时触发的各执行机任务记录' }}
        </span>
      </div>

      <div class="filters">
        <a-select
          v-model:value="filterStatus"
          placeholder="状态"
          allow-clear
          size="small"
          class="f-status"
          :options="statusOptions"
          @change="onStatusChange"
        />
        <PlatformSelect v-model:value="filterPlatform" />
        <a-select
          v-model:value="filterMachine"
          :placeholder="mode === 'local' ? '本机' : '执行机'"
          allow-clear
          show-search
          size="small"
          class="f-machine"
          :disabled="mode === 'local'"
          :options="machineOptions"
        />
        <a-input
          v-model:value="keyword"
          allow-clear
          size="small"
          class="f-kw"
          :placeholder="mode === 'local' ? '名称 / 任务 ID' : '名称 / 任务 ID / 机器'"
        />
        <a v-if="anyFilter" class="f-clear" @click="clearFilters">清除筛选</a>
        <span class="grow"></span>
        <span class="muted small">共 {{ mode === 'local' ? shownTasks.length : shownRemote.length }} 条</span>
      </div>

      <!-- 本机任务（详情走 TaskMonitor） -->
      <a-table
        v-if="mode === 'local'"
        :data-source="shownTasks"
        :columns="columns"
        :pagination="localPager"
        :loading="loadingLocal"
        row-key="id"
        size="small"
        bordered
        class="theme-table"
        :scroll="{ x: 960, y: TABLE_Y }"
        :custom-row="(record) => ({ onClick: () => openDetail(record, 'local') })"
        :locale="{ emptyText: anyFilter ? '没有符合筛选条件的任务' : '暂无任务' }"
        @change="(p: any) => onPage(localPager, p)"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'id'">
            <code>{{ record.id.slice(0, 8) }}…</code>
          </template>
          <template v-else-if="column.key === 'name'">
            <span :title="record.name || ''">{{ record.name || '-' }}</span>
          </template>
          <template v-else-if="column.key === 'platform'">
            <span v-if="!localPlatforms(record).length" class="muted">-</span>
            <span v-for="p in localPlatforms(record)" :key="p" class="pf-tag" :class="`pf-${p}`">{{ platformName(p) }}</span>
          </template>
          <template v-else-if="column.key === 'status'">
            <a-tag :color="statusColor(record.status)" class="m-0">{{ statusText(record.status) }}</a-tag>
            <div v-if="record.error" class="text-xs text-danger" :title="String(record.error)">
              {{ String(record.error).slice(0, 80) }}
            </div>
          </template>
          <template v-else-if="column.key === 'created_at'">
            {{ fmtTime(record.created_at) }}
          </template>
          <template v-else-if="column.key === 'duration'">
            {{ spanText(record.started_at, record.finished_at) }}
          </template>
          <template v-else-if="column.key === 'action'">
            <span class="ops" @click.stop>
              <a-button size="small" @click="openDetail(record, 'local')">详情</a-button>
              <a-tooltip :title="isEnded(record.status) ? '' : '任务结束后可看报告'">
                <a-button size="small" :disabled="!isEnded(record.status)" @click="goReport(record.id)">报告</a-button>
              </a-tooltip>
              <a-popconfirm
                v-if="isActive(record.status)"
                title="取消该本机任务？正在执行的用例会被中断。"
                @confirm="cancel(record.id)"
              >
                <a-button size="small" danger>取消</a-button>
              </a-popconfirm>
            </span>
          </template>
        </template>
      </a-table>

      <!-- 远程任务 -->
      <a-table
        v-else
        :data-source="shownRemote"
        :columns="remoteColumns"
        :pagination="remotePager"
        :loading="loadingRemote"
        row-key="task_id"
        size="small"
        bordered
        class="theme-table"
        :scroll="{ x: 1180, y: TABLE_Y }"
        :custom-row="(record) => ({ onClick: () => openDetail(record, 'remote') })"
        :locale="{
          emptyText: anyFilter ? '没有符合筛选条件的任务' : '暂无远程任务（在本控制台提交任务 / 定时触发后会记录在这里）',
        }"
        @change="(p: any) => onPage(remotePager, p)"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'task_id'">
            <code :title="record.task_id">{{ shortId(record.task_id) }}</code>
          </template>
          <template v-else-if="column.key === 'name'">
            <span :title="record.name || ''">{{ record.name || '-' }}</span>
          </template>
          <template v-else-if="column.key === 'platform'">
            <span v-if="record.platform" class="pf-tag" :class="`pf-${record.platform}`">{{ platformName(record.platform) }}</span>
            <span v-else class="muted">通用</span>
          </template>
          <template v-else-if="column.key === 'machine'">
            <code>{{ record.machine }}</code>
          </template>
          <template v-else-if="column.key === 'cases'">
            {{ record.case_count ?? '-' }}
          </template>
          <template v-else-if="column.key === 'status'">
            <a-tag :color="statusColor(record.status)" class="m-0">{{ statusText(record.status) }}</a-tag>
            <div v-if="record.error" class="text-xs text-danger" :title="String(record.error)">
              {{ String(record.error).slice(0, 80) }}
            </div>
          </template>
          <template v-else-if="column.key === 'created_at'">
            {{ fmtTime(record.created_at) }}
          </template>
          <template v-else-if="column.key === 'duration'">
            {{ spanText(record.created_at, record.finished_at) }}
          </template>
          <template v-else-if="column.key === 'action'">
            <span class="ops" @click.stop>
              <a-button size="small" @click="openDetail(record, 'remote')">详情</a-button>
              <a-tooltip :title="isEnded(record.status) ? '' : '任务结束后可看报告'">
                <a-button size="small" :disabled="!isEnded(record.status)" @click="goReport(record.task_id)">
                  报告
                </a-button>
              </a-tooltip>
              <a-popconfirm
                v-if="isActive(record.status)"
                title="停止该远程任务？将终止执行机上的任务进程。"
                @confirm="cancel(record.task_id)"
              >
                <a-button size="small" danger>停止</a-button>
              </a-popconfirm>
              <a-popconfirm title="仅从列表移除记录，不会停止执行机上的真实任务。" @confirm="removeRemoteRecord(record)">
                <a-button size="small" type="text">移除记录</a-button>
              </a-popconfirm>
            </span>
          </template>
        </template>
      </a-table>
    </a-card>

    <!-- 详情抽屉：本机用 TaskMonitor，远程用 RemoteTaskView（含停止 / 完整详情） -->
    <a-drawer v-model:open="drawerOpen" :title="drawerTitle" :width="drawerWidth" :footer="null">
      <template #extra>
        <a-space>
          <a-button size="small" :disabled="!drawerEnded" @click="goReport(drawerId)">
            <FileTextOutlined />查看报告
          </a-button>
          <a-button v-if="detailKind === 'remote' && drawerId" size="small" @click="router.push(`/test/monitor/${drawerId}`)">
            <ExpandOutlined />打开详情页
          </a-button>
        </a-space>
      </template>
      <template v-if="detailKind === 'local'">
        <TaskMonitor :task-id="drawerId" />
      </template>
      <RemoteTaskView v-else-if="detailKind === 'remote' && drawerId" :task-id="drawerId" />
    </a-drawer>
  </div>
</template>

<script lang="ts" setup>
  defineOptions({ name: 'Tasks' });
  import { ref, reactive, computed, watch, onMounted, onUnmounted } from 'vue';
  import { useRoute, useRouter } from 'vue-router';
  import { message } from 'ant-design-vue';
  import {
    DesktopOutlined,
    CloudServerOutlined,
    UnorderedListOutlined,
    ReloadOutlined,
    FileTextOutlined,
    ExpandOutlined,
  } from '@ant-design/icons-vue';
  import http from '@/api/platform/http';
  import TaskMonitor from '@/components/platform/TaskMonitor.vue';
  import RemoteTaskView from '@/components/platform/RemoteTaskView.vue';
  import PlatformSelect from './settings/PlatformSelect.vue';
  import SegTabs from './components/SegTabs.vue';
  import type { SegOption } from './components/SegTabs.vue';
  import { PLATFORMS, platformName, fmtTime, fmtDuration, statusText, statusColor } from './settings/common';

  type Mode = 'local' | 'remote';

  const route = useRoute();
  const router = useRouter();

  const MODE_KEY = 'at-web.tasks.mode';
  // 表格随视口自适应：中心页里页头、标签、卡头、视图切换、筛选和分页约占 470px
  const TABLE_Y = 'max(240px, calc(100vh - 470px))';

  function queryStr(key: string) {
    const raw = route.query[key];
    const value = Array.isArray(raw) ? raw[0] : raw;
    return value ? String(value) : '';
  }
  const isMode = (v: unknown): v is Mode => v === 'local' || v === 'remote';

  /** ?mode= 优先；只带 focus 时按 ID 判断（远程任务 ID 形如 task_<ts>_<ip>）；都没有就用上次的视图 */
  function initialMode(): Mode {
    const q = queryStr('mode');
    if (isMode(q)) return q;
    const focus = queryStr('focus');
    if (focus) return focus.startsWith('task_') ? 'remote' : 'local';
    return localStorage.getItem(MODE_KEY) === 'remote' ? 'remote' : 'local';
  }

  const mode = ref<Mode>(initialMode());

  const tasks = ref<any[]>([]);
  const remoteTasks = ref<any[]>([]);
  const loadingLocal = ref(false);
  const loadingRemote = ref(false);
  const loading = computed(() => (mode.value === 'local' ? loadingLocal.value : loadingRemote.value));
  const autoRefresh = ref(false);
  let timer: any = null;

  // ── 筛选：状态 / 平台 / 机器 / 关键词 ─────────────────────────
  const filterStatus = ref<string>();
  const filterPlatform = ref('all');
  const filterMachine = ref<string>();
  const keyword = ref('');

  const LOCAL_STATUS = ['pending', 'running', 'success', 'failed'];
  const REMOTE_STATUS = ['pending', 'running', 'success', 'failed', 'stopped'];
  const statusOptions = computed(() =>
    (mode.value === 'local' ? LOCAL_STATUS : REMOTE_STATUS).map((s) => ({ value: s, label: statusText(s) })),
  );
  const machineOptions = computed(() =>
    [...new Set(remoteTasks.value.map((t) => t.machine).filter(Boolean))].sort().map((m) => ({ value: m, label: m })),
  );
  const anyFilter = computed(
    () =>
      !!filterStatus.value ||
      filterPlatform.value !== 'all' ||
      (mode.value === 'remote' && !!filterMachine.value) ||
      !!keyword.value.trim(),
  );

  function clearFilters() {
    const reload = mode.value === 'local' && !!filterStatus.value;
    filterStatus.value = undefined;
    filterPlatform.value = 'all';
    filterMachine.value = undefined;
    keyword.value = '';
    if (reload) loadTasks();
  }

  /** 本机任务的状态筛选沿用接口参数（limit 50 内按状态取）；远程只在前端过滤 */
  function onStatusChange() {
    if (mode.value === 'local') loadTasks();
  }

  /** 本机任务没有平台字段：从执行结果和任务名（如 platform_a-2.0.1.2+platform_b-1.0-20260630）里取 */
  function localPlatforms(t: any): string[] {
    const set = new Set<string>();
    for (const pr of t.result?.platforms || []) if (pr?.platform) set.add(pr.platform);
    for (const tok of String(t.name || '').split(/[-+:/\s]/)) {
      if ((PLATFORMS as string[]).includes(tok)) set.add(tok);
    }
    return [...set];
  }

  const shownTasks = computed(() => {
    const kw = keyword.value.trim().toLowerCase();
    return tasks.value.filter((t) => {
      if (filterStatus.value && t.status !== filterStatus.value) return false;
      if (filterPlatform.value !== 'all' && !localPlatforms(t).includes(filterPlatform.value)) return false;
      if (kw && !`${t.name || ''} ${t.id || ''}`.toLowerCase().includes(kw)) return false;
      return true;
    });
  });

  const shownRemote = computed(() => {
    const kw = keyword.value.trim().toLowerCase();
    return remoteTasks.value.filter((t) => {
      if (filterStatus.value && t.status !== filterStatus.value) return false;
      if (filterPlatform.value !== 'all' && t.platform !== filterPlatform.value) return false;
      if (filterMachine.value && t.machine !== filterMachine.value) return false;
      if (kw && !`${t.name || ''} ${t.task_id || ''} ${t.machine || ''}`.toLowerCase().includes(kw)) return false;
      return true;
    });
  });

  const localRunning = computed(() => tasks.value.filter((t) => isActive(t.status)).length);
  const remoteRunning = computed(() => remoteTasks.value.filter((t) => isActive(t.status)).length);
  const modeOptions = computed<SegOption[]>(() => [
    { value: 'local', label: '本机任务', icon: DesktopOutlined, badge: localRunning.value ? `${localRunning.value} 运行中` : '' },
    { value: 'remote', label: '远程任务', icon: CloudServerOutlined, badge: remoteRunning.value ? `${remoteRunning.value} 运行中` : '' },
  ]);

  // ── 分页 ─────────────────────────────────────────────────────
  function makePager() {
    return reactive({
      current: 1,
      pageSize: 10,
      showSizeChanger: true,
      pageSizeOptions: ['10', '20', '50'],
      size: 'small' as const,
      showTotal: (total: number) => `共 ${total} 条`,
    });
  }
  const localPager = makePager();
  const remotePager = makePager();

  function onPage(pager: { current: number; pageSize: number }, p: any) {
    pager.current = p?.current || 1;
    pager.pageSize = p?.pageSize || pager.pageSize;
  }

  watch([filterStatus, filterPlatform, filterMachine, keyword], () => {
    localPager.current = 1;
    remotePager.current = 1;
  });

  const columns = [
    { title: 'ID', key: 'id', width: 110 },
    { title: '名称', dataIndex: 'name', key: 'name', ellipsis: true },
    { title: '平台', key: 'platform', width: 150 },
    { title: '状态', key: 'status', width: 120 },
    { title: '创建时间', key: 'created_at', width: 170 },
    { title: '耗时', key: 'duration', width: 100 },
    { title: '操作', key: 'action', width: 200, fixed: 'right' as const },
  ];

  const remoteColumns = [
    { title: 'ID', key: 'task_id', width: 120 },
    { title: '名称', dataIndex: 'name', key: 'name', ellipsis: true },
    { title: '平台', key: 'platform', width: 90 },
    { title: '执行机', key: 'machine', width: 130 },
    { title: '用例数', key: 'cases', width: 70 },
    { title: '状态', key: 'status', width: 150 },
    { title: '创建时间', key: 'created_at', width: 170 },
    { title: '耗时', key: 'duration', width: 90 },
    { title: '操作', key: 'action', width: 270, fixed: 'right' as const },
  ];

  function isActive(s: string) {
    return s === 'pending' || s === 'running';
  }
  function isEnded(s: string) {
    return !!s && !isActive(s);
  }
  function shortId(id: string) {
    return id.length > 16 ? id.slice(0, 8) + '…' : id;
  }
  function spanText(start?: number | null, end?: number | null) {
    if (!start || !end || end < start) return '-';
    return fmtDuration(end - start);
  }

  // ── 加载 ─────────────────────────────────────────────────────
  async function loadTasks() {
    loadingLocal.value = true;
    try {
      const params: any = { limit: 50 };
      if (filterStatus.value && LOCAL_STATUS.includes(filterStatus.value)) params.status = filterStatus.value;
      const { data } = await http.get('/tasks/', { params });
      tasks.value = Array.isArray(data) ? data : [];
    } catch {
      message.error('加载本机任务失败');
    } finally {
      loadingLocal.value = false;
    }
  }

  async function loadRemoteTasks() {
    loadingRemote.value = true;
    try {
      const { data } = await http.get('/tasks/remote-list');
      remoteTasks.value = Array.isArray(data) ? data : [];
    } catch {
      message.error('加载远程任务失败');
    } finally {
      loadingRemote.value = false;
    }
  }

  function refresh() {
    if (mode.value === 'local') return loadTasks();
    return loadRemoteTasks();
  }

  // ── 视图切换写进 ?mode= ──────────────────────────────────────
  watch(mode, (m) => {
    localStorage.setItem(MODE_KEY, m);
    if (filterStatus.value && !statusOptions.value.some((o) => o.value === filterStatus.value)) {
      filterStatus.value = undefined;
    }
    if (queryStr('mode') !== m) router.replace({ query: { ...route.query, mode: m } });
    refresh();
  });
  watch(
    () => route.query.mode,
    (v) => {
      if (isMode(v) && v !== mode.value) mode.value = v;
    },
  );

  // ── 详情抽屉 ─────────────────────────────────────────────────
  const drawerOpen = ref(false);
  const drawerId = ref('');
  const detailKind = ref<Mode>('local');
  // 抽屉宽度按窗口自适应（上限 1280），保证远程详情完整展示
  const drawerWidth = ref(1280);
  const drawerTitle = computed(() => (detailKind.value === 'local' ? '本机任务详情' : '远程任务详情'));
  const drawerEnded = computed(() => {
    const list = detailKind.value === 'local' ? tasks.value : remoteTasks.value;
    const key = detailKind.value === 'local' ? 'id' : 'task_id';
    const rec = list.find((t) => t[key] === drawerId.value);
    return !!rec && isEnded(rec.status);
  });

  function openDetail(record: any, kind: Mode) {
    drawerId.value = kind === 'local' ? record.id : record.task_id;
    detailKind.value = kind;
    if (typeof window !== 'undefined') {
      drawerWidth.value = Math.min(1280, Math.floor(window.innerWidth * 0.96));
    }
    drawerOpen.value = true;
  }

  // 关抽屉时去掉 ?focus=，免得切标签回来又自动打开
  watch(drawerOpen, (open) => {
    if (!open && route.query.focus) {
      const { focus: _focus, ...query } = route.query;
      router.replace({ query });
    }
  });

  function goReport(id: string) {
    if (id) router.push({ path: '/test/report', query: { task: id } });
  }

  async function cancel(id: string) {
    try {
      const { data } = await http.post(`/tasks/${id}/cancel`);
      if (data.success) {
        message.success('任务已停止');
        await refresh();
      } else {
        message.error(data.error || '取消失败');
      }
    } catch (e: any) {
      message.error(e.response?.data?.error || '取消失败');
    }
  }

  // 仅清理 Master 索引记录（机器已下架 / 不可达、状态卡住的远程任务）
  async function removeRemoteRecord(record: any) {
    try {
      const { data } = await http.post('/tasks/remote-remove', { task_id: record.task_id });
      if (data.success) {
        message.success('已移除记录');
        await loadRemoteTasks();
      } else {
        message.error(data.error || '移除失败');
      }
    } catch (e: any) {
      message.error(e?.response?.data?.error || '移除失败');
    }
  }

  watch(autoRefresh, (on) => {
    if (on) {
      timer = setInterval(refresh, 3000);
    } else if (timer) {
      clearInterval(timer);
      timer = null;
    }
  });

  // 从总览 / 顶栏 / 通知 / 执行用例跳转带 ?focus=<id>（可带 mode）：切到对应视图并打开详情
  async function openFocused() {
    const focus = queryStr('focus');
    if (!focus) return;
    const q = queryStr('mode');
    const kind: Mode = isMode(q) ? q : focus.startsWith('task_') ? 'remote' : 'local';
    if (mode.value !== kind) mode.value = kind;
    if (kind === 'remote') {
      openDetail({ task_id: focus }, 'remote');
      return;
    }
    if (!tasks.value.some((t) => t.id === focus)) await loadTasks();
    if (tasks.value.some((t) => t.id === focus)) {
      openDetail({ id: focus }, 'local');
      return;
    }
    try {
      await http.get(`/tasks/${focus}`);
      openDetail({ id: focus }, 'local');
    } catch {
      message.warning('本机任务里没有这条记录（服务重启后本机任务不保留）');
    }
  }

  onMounted(async () => {
    await Promise.all([loadTasks(), loadRemoteTasks()]);
    await openFocused();
  });
  // 已在本页时点通知只改 query，组件不重新挂载，需监听
  watch(
    () => route.query.focus,
    (v, old) => {
      if (v && v !== old) openFocused();
    },
  );
  onUnmounted(() => {
    if (timer) clearInterval(timer);
  });
</script>

<style lang="less" scoped>
  @import './settings/layout.less';

  .mode-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 16px;
  }

  .hint {
    color: var(--text-secondary);
    font-size: var(--vben-font-size-sm);
  }

  .filters {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin: 12px 0;

    :deep(input) {
      min-width: 0;
    }
  }

  .f-status {
    width: 110px;
  }

  .f-machine {
    width: 160px;
  }

  .f-kw {
    width: 220px;
  }

  .f-clear {
    font-size: 12px;
  }

  .grow {
    flex: 1;
  }

  .muted {
    color: var(--text-muted);
  }

  .ops {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .pf-tag + .pf-tag {
    margin-left: 4px;
  }

  .text-xs {
    font-size: var(--vben-font-size-sm);
  }

  .text-danger {
    color: var(--hue-red-text);
  }

  code {
    color: var(--accent);
  }
</style>
