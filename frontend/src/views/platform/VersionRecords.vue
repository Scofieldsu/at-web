<template>
  <div class="page">
    <a-card class="theme-card">
      <div class="toolbar">
        <span class="label">平台</span>
        <a-select v-model:value="platform" placeholder="选择平台" class="sel-pf" @change="onPlatformChange">
          <a-select-option v-for="p in platforms" :key="p" :value="p">
            <span class="pf-tag" :class="`pf-${p}`">{{ platformName(p) }}</span>
          </a-select-option>
        </a-select>

        <span class="label">版本</span>
        <a-select
          v-model:value="version"
          placeholder="选择版本"
          class="sel-ver"
          :disabled="!platform"
          show-search
          @change="onVersionChange"
        >
          <a-select-option v-for="v in versions" :key="v.version" :value="v.version">
            <span class="ver-opt">
              <span>{{ v.version }}</span>
              <span class="muted small">{{ v.updated_at ? fmtTime(v.updated_at).slice(5, 16) : '' }}</span>
            </span>
          </a-select-option>
        </a-select>
        <a-button :disabled="!platform" :loading="loadingCases" @click="refreshAll">刷新</a-button>

        <a-divider type="vertical" />

        <span class="label"><SwapOutlined /> 版本对比</span>
        <a-select
          v-model:value="compareVersion"
          allow-clear
          show-search
          placeholder="选一个版本对比"
          class="sel-ver"
          :disabled="!version || compareOptions.length === 0"
          @change="onCompareChange"
        >
          <a-select-option v-for="v in compareOptions" :key="v.version" :value="v.version">{{ v.version }}</a-select-option>
        </a-select>
        <a v-if="!compareVersion && prevVersion" class="small" @click="compareWith(prevVersion)">
          对比上一版本 {{ prevVersion }}
        </a>
      </div>
    </a-card>

    <template v-if="version">
      <div class="status-bar">
        <span class="stat"><span class="dot ok"></span>通过 <b>{{ stats.passed }}</b></span>
        <span class="stat"><span class="dot bad"></span>失败 <b>{{ stats.failed }}</b></span>
        <span class="stat"><span class="dot"></span>未测 <b>{{ stats.untested }}</b></span>
        <span class="stat muted">共 {{ cases.length }} 条 · 通过率 {{ passRate }}</span>
        <span v-if="currentMeta?.updated_at" class="stat muted">最近更新 {{ fmtTime(currentMeta.updated_at) }}</span>
        <template v-if="compareVersion">
          <span class="bar-sep"></span>
          <a-checkable-tag
            v-for="c in CHANGE_FILTERS"
            :key="c.key"
            :checked="changeFilter === c.key"
            class="ct"
            :class="`ct-${c.key}`"
            @change="changeFilter = changeFilter === c.key ? '' : c.key"
          >
            {{ c.label }} <b>{{ changeCounts[c.key] }}</b>
          </a-checkable-tag>
        </template>
        <span class="grow"></span>
        <a-checkbox v-model:checked="onlyFailed" :disabled="!stats.failed">仅看失败</a-checkbox>
        <a-button
          v-if="compareVersion"
          size="small"
          :disabled="!changeCounts.new_fail"
          @click="rerun(newFailNodeids, `${version} 相比 ${compareVersion} 新增的失败用例`)"
        >
          <RedoOutlined />重跑新增失败
        </a-button>
        <a-button
          size="small"
          type="primary"
          ghost
          :disabled="!failedNodeids.length"
          @click="rerun(failedNodeids, `${version} 的失败用例`)"
        >
          <RedoOutlined />重跑失败用例<span v-if="failedNodeids.length">（{{ failedNodeids.length }}）</span>
        </a-button>
      </div>

      <a-card class="theme-card">
        <template #title>
          <span class="sec-title tint-purple">
            <HistoryOutlined />{{ platformName(platform || '') }} · {{ version }}
            <template v-if="compareVersion"> 对比 {{ compareVersion }}</template>
            · 共 {{ shownRows.length }} 条用例
          </span>
        </template>
        <template #extra>
          <a-input v-model:value="keyword" allow-clear size="small" placeholder="搜索用例名 / 模块" class="kw" />
        </template>

        <a-table
          v-if="!compareVersion"
          :data-source="shownRows"
          :columns="caseColumns"
          :pagination="pagination"
          :loading="loadingCases"
          :row-key="keyOf"
          class="theme-table status-table"
          :custom-row="caseRowEvents"
          :locale="{ emptyText: onlyFailed ? '没有失败用例' : '暂无用例记录' }"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'case_name'">
              <span :title="record.nodeid || record.case_name">{{ record.case_name }}</span>
            </template>
            <template v-else-if="column.key === 'execution_steps'">
              <span v-if="record.execution_steps" class="step-cell" :title="record.execution_steps">
                {{ firstLine(record.execution_steps) }}
              </span>
              <span v-else class="muted">—</span>
            </template>
            <template v-else-if="column.key === 'passed'">
              <span class="status-badge" :class="badgeCls(record)">{{ stateText(record) }}</span>
            </template>
            <template v-else-if="column.key === 'latest_passed_report' || column.key === 'latest_report'">
              <a-tooltip v-if="record[column.key]" :title="record[column.key]">
                <a class="report-link" @click.stop="openReport(record[column.key])">{{ reportTime(record[column.key]) }}</a>
              </a-tooltip>
              <span v-else class="muted">—</span>
            </template>
          </template>
        </a-table>

        <a-table
          v-else
          :data-source="shownRows"
          :columns="compareColumns"
          :pagination="pagination"
          :loading="loadingCases || loadingCompare"
          row-key="key"
          class="theme-table status-table"
          :custom-row="compareRowEvents"
          :locale="{ emptyText: '没有符合条件的用例' }"
        >
          <template #headerCell="{ column }">
            <template v-if="column.key === 'base'">基线 {{ compareVersion }}</template>
            <template v-else-if="column.key === 'cur'">当前 {{ version }}</template>
          </template>
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'case_name'">
              <span :title="record.nodeid || record.case_name">{{ record.case_name }}</span>
            </template>
            <template v-else-if="column.key === 'base' || column.key === 'cur'">
              <template v-if="record[column.key === 'base' ? 'b' : 'a']">
                <span class="status-badge" :class="badgeCls(record[column.key === 'base' ? 'b' : 'a'])">
                  {{ stateText(record[column.key === 'base' ? 'b' : 'a']) }}
                </span>
              </template>
              <span v-else class="muted">未包含</span>
            </template>
            <template v-else-if="column.key === 'change'">
              <a-tag v-if="CHANGE_TAG[record.change]" :color="CHANGE_TAG[record.change].color" class="m-0">
                {{ CHANGE_TAG[record.change].text }}
              </a-tag>
              <span v-else class="muted">—</span>
            </template>
            <template v-else-if="column.key === 'report'">
              <a-tooltip v-if="record.a?.latest_report" :title="record.a.latest_report">
                <a class="report-link" @click.stop="openReport(record.a.latest_report)">
                  {{ reportTime(record.a.latest_report) }}
                </a>
              </a-tooltip>
              <span v-else class="muted">—</span>
            </template>
          </template>
        </a-table>
      </a-card>
    </template>

    <div v-else-if="!loadingInit" class="muted empty">
      {{ platforms.length ? '请先选择平台和版本查看记录' : '暂无版本测试记录（本机批量执行带版本号的用例后会自动记录）' }}
    </div>

    <a-drawer v-model:open="detailVisible" :title="detailTitle" width="60%">
      <template #extra>
        <a-button size="small" :disabled="!detailFile" @click="openInReport">
          <FileTextOutlined />在测试报告中打开
        </a-button>
      </template>
      <ReportDetail :detail="detail">
        <template #actions>
          <a-button
            size="small"
            type="primary"
            ghost
            :disabled="!detailFailed.length"
            @click="rerun(detailFailed, `报告 ${detailFile} 的失败用例`)"
          >
            <RedoOutlined />重跑失败用例<span v-if="detailFailed.length">（{{ detailFailed.length }}）</span>
          </a-button>
        </template>
      </ReportDetail>
    </a-drawer>
  </div>
</template>

<script lang="ts" setup>
  defineOptions({ name: 'VersionRecords' });
  import { ref, reactive, computed, onMounted, watch } from 'vue';
  import { useRoute, useRouter } from 'vue-router';
  import { HistoryOutlined, SwapOutlined, RedoOutlined, FileTextOutlined } from '@ant-design/icons-vue';
  import { message } from 'ant-design-vue';
  import http from '@/api/platform/http';
  import ReportDetail from './components/ReportDetail.vue';
  import { fetchReport, failedNodeids as reportFailed, rerunCases } from './components/reportDetail';
  import type { ReportData } from './components/reportDetail';
  import { PLATFORMS, platformName, fmtTime } from './settings/common';

  type CaseState = 'passed' | 'failed' | 'untested' | 'none';
  type Change = 'new_fail' | 'fixed' | 'still_fail' | 'added' | 'removed' | 'same';

  const route = useRoute();
  const router = useRouter();

  const platforms = ref<string[]>([]);
  const versions = ref<any[]>([]);
  const cases = ref<any[]>([]);
  const platform = ref<string>();
  const version = ref<string>();
  const compareVersion = ref<string>();
  const compareCases = ref<any[]>([]);
  const loadingInit = ref(true);
  const loadingCases = ref(false);
  const loadingCompare = ref(false);
  const onlyFailed = ref(false);
  const keyword = ref('');
  const changeFilter = ref<'' | 'new_fail' | 'fixed' | 'still_fail' | 'changed'>('');

  const pagination = reactive({
    current: 1,
    pageSize: 50,
    showSizeChanger: true,
    pageSizeOptions: ['20', '50', '100', '200'],
    size: 'small' as const,
    showTotal: (total: number) => `共 ${total} 条`,
    onChange: (page: number, size: number) => {
      pagination.current = page;
      pagination.pageSize = size;
    },
  });

  const caseColumns = [
    { title: '用例名', key: 'case_name', ellipsis: true, width: 260 },
    { title: '所属模块', dataIndex: 'module', key: 'module', ellipsis: true, width: 180 },
    { title: '用例执行步骤', key: 'execution_steps' },
    { title: '测试结果', key: 'passed', width: 110 },
    { title: '通过的最新报告', key: 'latest_passed_report', width: 160 },
    { title: '最新报告', key: 'latest_report', width: 160 },
  ];

  const compareColumns = [
    { title: '用例名', key: 'case_name', ellipsis: true },
    { title: '所属模块', dataIndex: 'module', key: 'module', ellipsis: true, width: 200 },
    { key: 'base', width: 150 },
    { key: 'cur', width: 150 },
    { title: '变化', key: 'change', width: 110 },
    { title: '当前版本最新报告', key: 'report', width: 170 },
  ];

  const CHANGE_FILTERS = [
    { key: 'new_fail', label: '新增失败' },
    { key: 'fixed', label: '已修复' },
    { key: 'still_fail', label: '一直失败' },
    { key: 'changed', label: '有变化' },
  ] as const;

  const CHANGE_TAG: Record<string, { text: string; color: string }> = {
    new_fail: { text: '新增失败', color: 'error' },
    fixed: { text: '已修复', color: 'success' },
    still_fail: { text: '一直失败', color: 'warning' },
    added: { text: '新用例', color: 'processing' },
    removed: { text: '本版未测', color: 'default' },
  };

  // ── 用例状态 ─────────────────────────────────────────────────
  function caseState(c?: any): CaseState {
    if (!c) return 'none';
    if (c.passed) return 'passed';
    if (c.outcome === 'skipped' || c.outcome === 'unknown') return 'untested';
    return 'failed';
  }
  function stateText(c: any) {
    const s = caseState(c);
    if (s === 'passed') return '通过';
    if (s === 'untested') return c.outcome === 'skipped' ? '跳过' : '未测';
    return c.outcome === 'error' ? '出错' : '失败';
  }
  function badgeCls(c: any) {
    return { passed: 'passed', failed: 'failed', untested: 'skipped', none: '' }[caseState(c)];
  }
  function keyOf(c: any): string {
    return c.nodeid || c.case_name;
  }
  function nodeidOf(c: any): string {
    return c.nodeid || (c.case_path ? `${c.case_path}::${c.case_name}` : c.case_name);
  }
  function changeOf(base: CaseState, cur: CaseState): Change {
    if (cur === 'failed') return base === 'failed' ? 'still_fail' : 'new_fail';
    if (cur === 'passed' && base === 'failed') return 'fixed';
    if (base === 'none') return 'added';
    if (cur === 'none') return 'removed';
    return 'same';
  }

  const stats = computed(() => {
    const s = { passed: 0, failed: 0, untested: 0 };
    for (const c of cases.value) {
      const st = caseState(c);
      if (st === 'passed') s.passed++;
      else if (st === 'failed') s.failed++;
      else s.untested++;
    }
    return s;
  });
  const passRate = computed(() =>
    cases.value.length ? `${((stats.value.passed / cases.value.length) * 100).toFixed(1)}%` : '-',
  );
  const failedNodeids = computed(() => cases.value.filter((c) => caseState(c) === 'failed').map(nodeidOf));
  const currentMeta = computed(() => versions.value.find((v) => v.version === version.value));

  const compareRows = computed(() => {
    const map = new Map<string, any>();
    for (const c of cases.value) {
      map.set(keyOf(c), { key: keyOf(c), nodeid: c.nodeid, case_name: c.case_name, module: c.module, a: c });
    }
    for (const c of compareCases.value) {
      const row = map.get(keyOf(c)) || { key: keyOf(c), nodeid: c.nodeid, case_name: c.case_name, module: c.module };
      row.b = c;
      map.set(keyOf(c), row);
    }
    return [...map.values()]
      .map((r) => ({ ...r, change: changeOf(caseState(r.b), caseState(r.a)) }))
      .sort((x, y) => `${x.module || ''}/${x.case_name}`.localeCompare(`${y.module || ''}/${y.case_name}`));
  });
  const changeCounts = computed(() => {
    const c: Record<string, number> = { new_fail: 0, fixed: 0, still_fail: 0, changed: 0 };
    for (const r of compareRows.value) {
      if (r.change in c) c[r.change]++;
      if (r.change === 'new_fail' || r.change === 'fixed') c.changed++;
    }
    return c;
  });
  const newFailNodeids = computed(() =>
    compareRows.value.filter((r) => r.change === 'new_fail' && r.a).map((r) => nodeidOf(r.a)),
  );

  const shownRows = computed(() => {
    const kw = keyword.value.trim().toLowerCase();
    const hit = (r: any) =>
      !kw || (r.case_name || '').toLowerCase().includes(kw) || (r.module || '').toLowerCase().includes(kw);
    if (!compareVersion.value) {
      return cases.value.filter((c) => hit(c) && (!onlyFailed.value || caseState(c) === 'failed'));
    }
    return compareRows.value.filter((r) => {
      if (!hit(r)) return false;
      if (onlyFailed.value && caseState(r.a) !== 'failed') return false;
      if (changeFilter.value === 'changed') return r.change === 'new_fail' || r.change === 'fixed';
      if (changeFilter.value) return r.change === changeFilter.value;
      return true;
    });
  });
  watch([keyword, onlyFailed, changeFilter, version, compareVersion], () => {
    pagination.current = 1;
  });

  const compareOptions = computed(() => versions.value.filter((v) => v.version !== version.value));
  /** 版本列表按版本号从新到旧排，「上一版本」= 当前版本后面那个 */
  const prevVersion = computed(() => {
    const i = versions.value.findIndex((v) => v.version === version.value);
    return i >= 0 ? versions.value[i + 1]?.version : undefined;
  });

  function firstLine(text: string) {
    if (!text) return '';
    const line = text.split('\n')[0].trim();
    return line.length > 60 ? line.slice(0, 60) + '…' : line;
  }

  /** 结果文件名里的时间（batch_platform_a_20260630_091500.json → 2026-06-30 09:15） */
  function reportTime(file: string) {
    const m = /(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})/.exec(file || '');
    return m ? `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}` : file;
  }

  // ── 地址栏同步 ───────────────────────────────────────────────
  function queryStr(key: string) {
    const raw = route.query[key];
    const value = Array.isArray(raw) ? raw[0] : raw;
    return value ? String(value) : '';
  }

  function syncQuery() {
    const query: Record<string, any> = { ...route.query };
    const set = (k: string, v?: string) => {
      if (v) query[k] = v;
      else delete query[k];
    };
    set('platform', platform.value);
    set('version', version.value);
    set('compare', compareVersion.value);
    if (route.meta.hub) {
      router.replace({ query });
      return;
    }
    // 本页路由没有 meta.hub，layouts/page 以 fullPath 作页面 key：router.replace 改 query 会重建整页并播放过渡，所以只改地址栏
    const target = router.resolve({ path: route.path, query });
    if (window.history.state?.current === target.fullPath) return;
    window.history.replaceState({ ...window.history.state, current: target.fullPath }, '', target.href);
  }

  // ── 数据加载 ─────────────────────────────────────────────────
  function sortPlatforms(list: string[]) {
    const order = (p: string) => {
      const i = (PLATFORMS as string[]).indexOf(p);
      return i < 0 ? PLATFORMS.length : i;
    };
    return [...list].sort((a, b) => order(a) - order(b) || a.localeCompare(b));
  }

  async function loadPlatforms() {
    try {
      const { data } = await http.get('/version-records/platforms');
      platforms.value = sortPlatforms(Array.isArray(data) ? data : []);
      if (platform.value && !platforms.value.includes(platform.value)) {
        platform.value = undefined;
        version.value = undefined;
        compareVersion.value = undefined;
        versions.value = [];
        cases.value = [];
      }
    } catch {
      message.error('加载平台列表失败');
    }
  }

  async function loadVersions() {
    if (!platform.value) return;
    try {
      const { data } = await http.get(`/version-records/${platform.value}/versions`);
      const list = Array.isArray(data) ? data : [];
      versions.value = list.sort((a: any, b: any) =>
        String(b.version || '').localeCompare(String(a.version || ''), undefined, { numeric: true }),
      );
    } catch {
      message.error('加载版本列表失败');
    }
  }

  async function fetchCases(v: string) {
    const { data } = await http.get(`/version-records/${platform.value}/${v}`);
    return Array.isArray(data?.cases) ? data.cases : [];
  }

  async function loadCases() {
    if (!platform.value || !version.value) {
      cases.value = [];
      return;
    }
    loadingCases.value = true;
    try {
      cases.value = await fetchCases(version.value);
    } catch {
      message.error('加载版本用例失败');
    } finally {
      loadingCases.value = false;
    }
  }

  async function loadCompare() {
    if (!platform.value || !compareVersion.value) {
      compareCases.value = [];
      return;
    }
    loadingCompare.value = true;
    try {
      compareCases.value = await fetchCases(compareVersion.value);
    } catch {
      message.error('加载对比版本用例失败');
    } finally {
      loadingCompare.value = false;
    }
  }

  async function onPlatformChange() {
    version.value = undefined;
    compareVersion.value = undefined;
    cases.value = [];
    compareCases.value = [];
    await loadVersions();
    version.value = versions.value[0]?.version;
    syncQuery();
    await loadCases();
  }

  async function onVersionChange() {
    if (compareVersion.value === version.value) {
      compareVersion.value = undefined;
      compareCases.value = [];
    }
    syncQuery();
    await loadCases();
  }

  async function onCompareChange() {
    changeFilter.value = '';
    syncQuery();
    await loadCompare();
  }

  function compareWith(v: string) {
    compareVersion.value = v;
    onCompareChange();
  }

  async function refreshAll() {
    await loadVersions();
    await Promise.all([loadCases(), loadCompare()]);
  }

  /** 进页：读 ?platform=&version=&compare=，没有就选第一个平台的最新版本 */
  async function initRecords() {
    loadingInit.value = true;
    try {
      await loadPlatforms();
      const qp = queryStr('platform');
      const qv = queryStr('version');
      const qc = queryStr('compare');
      if (qp && !platforms.value.includes(qp)) message.warning(`没有「${platformName(qp)}」的版本测试记录`);
      platform.value = platforms.value.includes(qp) ? qp : platforms.value[0];
      if (!platform.value) return;
      await loadVersions();
      const has = (v: string) => versions.value.some((x) => x.version === v);
      if (qv && qp === platform.value && !has(qv)) {
        message.warning(`${platformName(platform.value)} 没有 ${qv} 版本的测试记录，已显示最新版本`);
      }
      version.value = qv && has(qv) ? qv : versions.value[0]?.version;
      compareVersion.value = qc && qc !== version.value && has(qc) ? qc : undefined;
      syncQuery();
      await Promise.all([loadCases(), loadCompare()]);
    } finally {
      loadingInit.value = false;
    }
  }

  // ── 报告详情 / 重跑 ──────────────────────────────────────────
  const detailVisible = ref(false);
  const detail = ref<ReportData | null>(null);
  const detailTitle = ref('');
  const detailFile = ref('');
  const detailFailed = computed(() => reportFailed(detail.value));
  let detailSeq = 0;

  async function openReport(filename: string) {
    if (!filename) return;
    const seq = ++detailSeq;
    detailFile.value = filename;
    detailTitle.value = `${filename} · ${reportTime(filename)}`;
    detail.value = null;
    detailVisible.value = true;
    try {
      const data = await fetchReport({ remote: false, file: filename });
      if (seq !== detailSeq) return;
      if (!data) {
        message.warning('该报告文件没有用例结果');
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

  function caseRowEvents(record: any) {
    // 点行打开最新报告：优先通过的那份，否则最近一份
    return { onClick: () => openReport(record.latest_passed_report || record.latest_report) };
  }

  function compareRowEvents(record: any) {
    const c = record.a || record.b;
    return { onClick: () => c && openReport(c.latest_report || c.latest_passed_report) };
  }

  function openInReport() {
    if (detailFile.value) router.push({ path: '/test/report', query: { open: detailFile.value } });
  }

  function rerun(nodeids: string[], what: string) {
    if (!nodeids.length) {
      message.info('没有可重跑的失败用例');
      return;
    }
    rerunCases(router, {
      platform: platform.value,
      cases: nodeids,
      source: `版本测试记录 ${platformName(platform.value || '')} ${what}`,
    });
  }

  onMounted(initRecords);
</script>

<style lang="less" scoped>
  @import './settings/layout.less';

  .page {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 16px;
  }

  .toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }

  .label {
    color: var(--text-primary);
    font-size: var(--vben-font-size-lg);
    font-weight: 700;
  }

  .sel-pf {
    width: 150px;
  }

  .sel-ver {
    width: 200px;
  }

  .toolbar :deep(input),
  .kw :deep(input) {
    min-width: 0;
  }

  /* 选中项后面 antd 会补一个 ::after 占位，块级 flex 会把它挤到第二行、撑出输入框 */
  .ver-opt {
    display: inline-flex;
    width: 100%;
    justify-content: space-between;
    gap: 12px;
    vertical-align: top;
  }

  .kw {
    width: 220px;
  }

  .status-bar b {
    font-variant-numeric: tabular-nums;
  }

  .bar-sep {
    width: 1px;
    height: 16px;
    background: var(--border-color);
  }

  .ct {
    margin: 0;
    padding: 1px 10px;
    border: 1px solid var(--border-color);
    border-radius: 12px;
    line-height: 20px;

    &.ant-tag-checkable-checked {
      border-color: var(--accent);
      background: rgba(var(--accent-rgb), 0.12);
      color: var(--accent);
    }

    &.ct-new_fail b {
      color: var(--hue-red-text);
    }

    &.ct-fixed b {
      color: var(--hue-green-text);
    }

    &.ct-still_fail b {
      color: var(--hue-orange-text);
    }
  }

  .muted {
    color: var(--text-muted);
  }

  .empty {
    padding: 60px;
    text-align: center;
  }

  .report-link {
    color: var(--accent);
    font-size: var(--vben-font-size-sm);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;

    &:hover {
      text-decoration: underline;
    }
  }

  .status-table :deep(.ant-table-row) {
    cursor: pointer;
  }

  .step-cell {
    display: -webkit-box;
    overflow: hidden;
    color: var(--text-secondary);
    font-size: var(--vben-font-size-sm);
    line-height: 1.5;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
  }
</style>
