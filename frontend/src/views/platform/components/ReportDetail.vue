<template>
  <div v-if="detail" class="rd">
    <div class="rd-hero">
      <div class="rd-ring" :class="rateLevel">
        <svg viewBox="0 0 80 80">
          <circle class="track" cx="40" cy="40" :r="RING_R" />
          <circle
            v-if="Number(passRate) > 0"
            class="bar"
            cx="40"
            cy="40"
            :r="RING_R"
            :stroke-dasharray="`${(Number(passRate) / 100) * RING_C} ${RING_C}`"
          />
        </svg>
        <div class="rd-ring-text">
          <b>{{ passRate }}<small>%</small></b>
          <span>通过率</span>
        </div>
      </div>
      <div class="rd-hero-main">
        <div class="rd-hero-top">
          <span class="rd-verdict" :class="rateLevel">{{ verdict }}</span>
          <span class="rd-meta">
            总计 <b>{{ total }}</b> 条<span class="sep">·</span><FieldTimeOutlined />
            {{ detail.duration ? fmtDuration(detail.duration) : '-' }}
          </span>
        </div>
        <div class="rd-stack">
          <span
            v-for="s in stats"
            v-show="s.count"
            :key="s.key"
            :class="s.key"
            :style="{ width: total ? `${(s.count / total) * 100}%` : '0' }"
          ></span>
        </div>
        <div class="rd-stats">
          <div v-for="s in stats" :key="s.key" class="rd-stat" :class="[s.key, { zero: !s.count }]">
            <span class="dot"></span>
            <span class="label">{{ s.label }}</span>
            <b class="num">{{ s.count }}</b>
          </div>
        </div>
      </div>
    </div>

    <div class="rd-bar">
      <SegTabs
        :value="onlyFailed ? 'failed' : 'all'"
        :options="filterOptions"
        size="small"
        @update:value="(v: string) => (onlyFailed = v === 'failed')"
      />
      <span class="rd-grow"></span>
      <slot name="actions"></slot>
    </div>

    <div class="rd-suites">
      <div v-if="!suiteData.length" class="rd-empty">{{ onlyFailed ? '没有失败用例' : '报告中没有用例' }}</div>
      <section v-for="suite in suiteData" :key="suite.name" class="rd-suite" :class="suite.cls">
        <header class="rd-suite-head" @click="toggleSuite(suite.name)">
          <RightOutlined class="rd-chev" :class="{ open: suite.open }" />
          <FileTextOutlined class="rd-file" />
          <span class="rd-suite-name">{{ suite.name }}</span>
          <span class="rd-pills">
            <span v-if="suite.passed" class="pill passed">通过 {{ suite.passed }}</span>
            <span v-if="suite.failed" class="pill failed">失败 {{ suite.failed }}</span>
            <span v-if="suite.error" class="pill error">错误 {{ suite.error }}</span>
            <span v-if="suite.skipped" class="pill skipped">跳过 {{ suite.skipped }}</span>
          </span>
          <span class="rd-grow"></span>
          <span class="rd-suite-total">{{ suite.total }} 条</span>
          <span class="rd-dur">{{ suite.duration }}s</span>
        </header>

        <div v-show="suite.open" class="rd-cases">
          <div v-for="tc in suite.cases" :key="tc.nodeid" class="rd-case" :class="tc.outcome">
            <div class="rd-case-head" :class="{ clickable: tc.hasPhases }" @click="toggleCase(tc)">
              <component :is="outcomeIcon(tc.outcome)" class="rd-oc" />
              <span class="rd-case-name" :title="tc.nodeid">
                <span v-if="tc.prefix" class="rd-prefix">{{ tc.prefix }}</span>{{ tc.leaf }}
              </span>
              <span class="rd-grow"></span>
              <span class="rd-dur">{{ tc.duration ? tc.duration.toFixed(2) + 's' : '' }}</span>
              <RightOutlined v-if="tc.hasPhases" class="rd-chev" :class="{ open: tc.open }" />
            </div>

            <div v-if="tc.message" class="rd-msg">
              <div class="rd-msg-line">{{ tc.messageLine }}</div>
              <pre v-if="tc.messageBody">{{ tc.messageBody }}</pre>
            </div>

            <div v-if="tc.open && tc.hasPhases" class="rd-flow">
              <div v-for="phase in tc.phases" :key="phase.name" class="rd-step" :class="phase.outcome">
                <span class="rd-step-dot"></span>
                <div class="rd-step-head">
                  <span class="rd-step-name">{{ phase.label }}</span>
                  <span class="rd-step-tag">{{ outcomeText(phase.outcome) }}</span>
                  <span class="rd-grow"></span>
                  <span class="rd-dur">{{ phase.duration.toFixed(2) }}s</span>
                </div>
                <pre v-if="phase.stdout" class="rd-log" v-html="highlightLog(phase.stdout)"></pre>
              </div>
              <div v-if="tc.screenshot" class="rd-shot">
                <div class="rd-shot-head"><PictureOutlined />失败截图</div>
                <img :src="`${apiBase}/cases/screenshots/${tc.screenshot}`" @error="hideBroken" />
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  </div>
  <div v-else class="rd-empty">{{ placeholder }}</div>
</template>

<script lang="ts" setup>
  import { computed, ref, watch } from 'vue';
  import {
    CheckCircleFilled,
    CloseCircleFilled,
    ExclamationCircleFilled,
    FieldTimeOutlined,
    FileTextOutlined,
    MinusCircleFilled,
    PictureOutlined,
    RightOutlined,
  } from '@ant-design/icons-vue';
  import http from '@/api/platform/http';
  import { fmtDuration } from '../settings/common';
  import SegTabs from './SegTabs.vue';
  import type { SegOption } from './SegTabs.vue';
  import { isFailOutcome } from './reportDetail';
  import type { ReportData } from './reportDetail';

  const props = withDefaults(defineProps<{ detail: ReportData | null; placeholder?: string }>(), {
    placeholder: '加载中…',
  });

  const apiBase = http.defaults.baseURL || '';
  const RING_R = 34;
  const RING_C = 2 * Math.PI * RING_R;

  const onlyFailed = ref(false);
  const suiteOpen = ref<Record<string, boolean>>({});
  const caseOpen = ref<Record<string, boolean>>({});

  watch(
    () => props.detail,
    () => {
      onlyFailed.value = false;
      suiteOpen.value = {};
      caseOpen.value = {};
    },
  );

  const total = computed(() => props.detail?.summary?.total || (props.detail?.tests?.length ?? 0));
  const passRate = computed(() => {
    if (!total.value) return 0;
    return (((props.detail?.summary?.passed || 0) / total.value) * 100).toFixed(1);
  });
  const failCount = computed(() => (props.detail?.tests || []).filter((t) => isFailOutcome(t.outcome)).length);

  const stats = computed(() => {
    const s = props.detail?.summary || {};
    return [
      { key: 'passed', label: '通过', count: s.passed || 0 },
      { key: 'failed', label: '失败', count: s.failed || 0 },
      { key: 'error', label: '错误', count: s.error || 0 },
      { key: 'skipped', label: '跳过', count: s.skipped || 0 },
    ];
  });
  const badCount = computed(() => (props.detail?.summary?.failed || 0) + (props.detail?.summary?.error || 0));
  const rateLevel = computed(() => {
    if (!total.value) return 'none';
    if (!badCount.value) return 'ok';
    return Number(passRate.value) >= 80 ? 'warn' : 'bad';
  });
  const verdict = computed(() => {
    if (!total.value) return '没有用例';
    return badCount.value ? `${badCount.value} 条未通过` : '全部通过';
  });
  const filterOptions = computed<SegOption[]>(() => [
    { value: 'all', label: '全部用例', count: props.detail?.tests?.length ?? 0 },
    { value: 'failed', label: '只看失败', count: failCount.value, dot: failCount.value ? 'bad' : undefined },
  ]);

  const PHASE_LABEL: Record<string, string> = { setup: 'Setup', call: 'Call', teardown: 'Teardown' };

  const suiteData = computed(() => {
    const tests = (props.detail?.tests || []).filter((t) => !onlyFailed.value || isFailOutcome(t.outcome));
    const groups: Record<string, any> = {};
    for (const t of tests) {
      const file = (t.nodeid || '').split('::')[0] || 'unknown';
      if (!groups[file]) groups[file] = { name: file, cases: [], total: 0, passed: 0, failed: 0, error: 0, skipped: 0, duration: 0 };
      const parts = (t.nodeid || '').split('::');
      const shortName = parts.length > 2 ? parts.slice(1).join('::') : t.nodeid;
      const lines = (t.message || '').split('\n');

      const phases: { name: string; label: string; outcome: string; duration: number; stdout: string }[] = [];
      for (const name of ['setup', 'call', 'teardown'] as const) {
        const phase = t[name];
        if (phase) {
          phases.push({
            name,
            label: PHASE_LABEL[name],
            outcome: phase.outcome || 'passed',
            duration: phase.duration || 0,
            stdout: phase.stdout || '',
          });
        }
      }

      groups[file].cases.push({
        ...t,
        shortName,
        // 套件标题已是文件名，用例只显示 类名:: + 函数名
        prefix: parts.length > 2 ? parts.slice(1, -1).join('::') + '::' : '',
        leaf: parts.length > 1 ? parts[parts.length - 1] : shortName,
        messageLine: lines[0] || '',
        messageBody: lines.slice(1).filter(Boolean).join('\n') || '',
        phases,
        hasPhases: phases.length > 0,
        // 失败 / 错误用例默认展开，直接看到日志和截图
        open: caseOpen.value[t.nodeid] ?? isFailOutcome(t.outcome),
        screenshot: t.metadata?.screenshot || '',
      });
      const g = groups[file];
      g.total++;
      if (t.outcome === 'passed') g.passed++;
      else if (t.outcome === 'failed') g.failed++;
      else if (t.outcome === 'error') g.error++;
      else if (t.outcome === 'skipped') g.skipped++;
      g.duration = Math.max(g.duration, t.duration || 0);
    }
    return Object.values(groups).map((g) => ({
      ...g,
      cls: g.failed || g.error ? 'failed' : g.skipped === g.total ? 'skipped' : 'passed',
      open: suiteOpen.value[g.name] !== false,
      duration: g.duration.toFixed(2),
    }));
  });

  function toggleSuite(name: string) {
    suiteOpen.value[name] = !(suiteOpen.value[name] !== false);
  }

  function toggleCase(tc: any) {
    if (tc.hasPhases) caseOpen.value[tc.nodeid] = !tc.open;
  }

  function outcomeIcon(o: string) {
    return { passed: CheckCircleFilled, failed: CloseCircleFilled, error: ExclamationCircleFilled }[o] || MinusCircleFilled;
  }

  const outcomeText = (o: string) => ({ passed: '通过', failed: '失败', error: '错误', skipped: '跳过' })[o] || o;

  function hideBroken(e: Event) {
    (e.target as HTMLElement).style.display = 'none';
  }

  /** 日志里的状态标记着色；先转义 HTML，防止日志内容经 v-html 注入 */
  function highlightLog(log: string): string {
    return log
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\[success\]/gi, '<span class="log-success">[success]</span>')
      .replace(/\[running\]/gi, '<span class="log-running">[running]</span>')
      .replace(/\[error\]/gi, '<span class="log-error">[error]</span>')
      .replace(/\[!\]/g, '<span class="log-error">[!]</span>')
      .replace(/\[OK\]/g, '<span class="log-success">[OK]</span>')
      .replace(/\[i\]/g, '<span class="log-info">[i]</span>');
  }
</script>

<style lang="less" scoped>
  // 状态色只用在图标、圆点、计数和细边上，正文统一走文字色
  .rd {
    --rd-ok: var(--hue-green);
    --rd-ok-text: var(--hue-green-text);
    --rd-ok-rgb: var(--hue-green-rgb);
    --rd-bad: var(--hue-red);
    --rd-bad-text: var(--hue-red-text);
    --rd-bad-rgb: var(--hue-red-rgb);
    --rd-skip: var(--hue-orange);
    --rd-skip-text: var(--hue-orange-text);
    --rd-skip-rgb: var(--hue-orange-rgb);
    --rd-code-bg: rgba(var(--fg-rgb), 0.035);

    color: var(--text-primary);
  }

  .rd-empty {
    padding: 24px 12px;
    color: var(--text-muted);
    text-align: center;
  }

  .rd-grow {
    flex: 1;
  }

  .rd-dur {
    color: var(--text-muted);
    font-family: var(--font-mono, ui-monospace, Consolas, monospace);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  // ── 概览 ─────────────────────────────────────────────
  .rd-hero {
    display: flex;
    align-items: center;
    gap: 24px;
    margin-bottom: 16px;
    padding: 18px 22px;
    border: 1px solid var(--border-color);
    border-radius: var(--vben-radius-lg, 10px);
    background: var(--bg-card-alt);
  }

  .rd-ring {
    position: relative;
    flex: none;
    width: 104px;
    height: 104px;
    --ring: var(--text-muted);

    &.ok {
      --ring: var(--rd-ok);
    }

    &.warn {
      --ring: var(--rd-skip);
    }

    &.bad {
      --ring: var(--rd-bad);
    }

    svg {
      width: 100%;
      height: 100%;
      transform: rotate(-90deg);
    }

    circle {
      fill: none;
      stroke-width: 7;
    }

    .track {
      stroke: rgba(var(--fg-rgb), 0.08);
    }

    .bar {
      transition: stroke-dasharray 400ms ease-out;
      stroke: var(--ring);
      stroke-linecap: round;
    }
  }

  .rd-ring-text {
    display: flex;
    position: absolute;
    inset: 0;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    line-height: 1.1;

    b {
      font-size: 22px;
      font-variant-numeric: tabular-nums;
      font-weight: 700;
    }

    small {
      margin-left: 1px;
      font-size: 12px;
      font-weight: 600;
    }

    span {
      margin-top: 2px;
      color: var(--text-muted);
      font-size: 12px;
    }
  }

  .rd-hero-main {
    flex: 1;
    min-width: 0;
  }

  .rd-hero-top {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 6px 14px;
    margin-bottom: 10px;
  }

  .rd-verdict {
    font-size: 16px;
    font-weight: 700;

    &.ok {
      color: var(--rd-ok-text);
    }

    &.warn {
      color: var(--rd-skip-text);
    }

    &.bad {
      color: var(--rd-bad-text);
    }

    &.none {
      color: var(--text-muted);
    }
  }

  .rd-meta {
    color: var(--text-secondary);
    font-size: 13px;

    b {
      color: var(--text-primary);
      font-variant-numeric: tabular-nums;
    }

    .sep {
      margin: 0 8px;
      color: var(--text-muted);
    }

    .anticon {
      margin-right: 2px;
      color: var(--text-muted);
    }
  }

  .rd-stack {
    display: flex;
    gap: 2px;
    height: 8px;
    margin-bottom: 12px;
    overflow: hidden;
    border-radius: 4px;
    background: rgba(var(--fg-rgb), 0.08);

    span {
      min-width: 4px;
      transition: width 400ms ease-out;
    }

    .passed {
      background: var(--rd-ok);
    }

    .failed {
      background: var(--rd-bad);
    }

    .error {
      background: rgba(var(--rd-bad-rgb), 0.55);
    }

    .skipped {
      background: var(--rd-skip);
    }
  }

  .rd-stats {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
  }

  .rd-stat {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 10px;
    border: 1px solid var(--border-color);
    border-radius: 8px;
    background: var(--bg-card);
    font-size: 12px;

    .dot {
      width: 8px;
      height: 8px;
      border-radius: 2px;
      background: var(--text-muted);
    }

    .label {
      color: var(--text-secondary);
    }

    .num {
      margin-left: auto;
      font-size: 18px;
      font-variant-numeric: tabular-nums;
      line-height: 1.2;
    }

    &.passed {
      .dot {
        background: var(--rd-ok);
      }

      .num {
        color: var(--rd-ok-text);
      }
    }

    &.failed {
      .dot {
        background: var(--rd-bad);
      }

      .num {
        color: var(--rd-bad-text);
      }
    }

    &.error {
      .dot {
        background: rgba(var(--rd-bad-rgb), 0.55);
      }

      .num {
        color: var(--rd-bad-text);
      }
    }

    &.skipped {
      .dot {
        background: var(--rd-skip);
      }

      .num {
        color: var(--rd-skip-text);
      }
    }

    &.zero .num {
      color: var(--text-muted);
      font-weight: 500;
    }
  }

  .rd-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-bottom: 12px;
  }

  // ── 套件 / 用例 ──────────────────────────────────────
  .rd-suites {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .rd-suite {
    overflow: hidden;
    border: 1px solid var(--border-color);
    border-radius: var(--vben-radius-lg, 10px);
    border-left: 3px solid var(--rd-ok);
    background: var(--bg-card);

    &.failed {
      border-left-color: var(--rd-bad);
    }

    &.skipped {
      border-left-color: var(--rd-skip);
    }
  }

  .rd-suite-head {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 10px 14px 10px 13px;
    background: var(--bg-card-alt);
    cursor: pointer;
    user-select: none;

    &:hover .rd-suite-name {
      color: var(--accent);
    }
  }

  .rd-chev {
    flex: none;
    transition: transform 150ms ease-out;
    color: var(--text-muted);
    font-size: 11px;

    &.open {
      transform: rotate(90deg);
    }
  }

  .rd-file {
    color: var(--text-muted);
  }

  .rd-suite-name {
    min-width: 0;
    overflow: hidden;
    transition: color 150ms ease-out;
    font-family: var(--font-mono, ui-monospace, Consolas, monospace);
    font-size: 13px;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .rd-pills {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .pill {
    padding: 0 7px;
    border-radius: 9px;
    font-size: 11px;
    font-weight: 600;
    line-height: 18px;
    white-space: nowrap;

    &.passed {
      background: rgba(var(--rd-ok-rgb), 0.12);
      color: var(--rd-ok-text);
    }

    &.failed,
    &.error {
      background: rgba(var(--rd-bad-rgb), 0.12);
      color: var(--rd-bad-text);
    }

    &.skipped {
      background: rgba(var(--rd-skip-rgb), 0.14);
      color: var(--rd-skip-text);
    }
  }

  .rd-suite-total {
    color: var(--text-secondary);
    font-size: 12px;
    white-space: nowrap;
  }

  .rd-case {
    border-top: 1px solid var(--border-color);

    &.failed,
    &.error {
      background: rgba(var(--rd-bad-rgb), 0.035);
    }
  }

  .rd-case-head {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 9px 14px 9px 35px;

    &.clickable {
      cursor: pointer;
      user-select: none;

      &:hover {
        background: rgba(var(--fg-rgb), 0.03);
      }
    }
  }

  .rd-oc {
    flex: none;
    color: var(--text-muted);
    font-size: 15px;

    .passed > .rd-case-head > & {
      color: var(--rd-ok);
    }

    .failed > .rd-case-head > &,
    .error > .rd-case-head > & {
      color: var(--rd-bad);
    }

    .skipped > .rd-case-head > & {
      color: var(--rd-skip);
    }
  }

  .rd-case-name {
    min-width: 0;
    overflow: hidden;
    font-size: 13px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .rd-prefix {
    color: var(--text-muted);
  }

  .rd-msg {
    margin: 0 14px 10px 60px;
    padding: 8px 12px;
    border-left: 3px solid var(--rd-bad);
    border-radius: 0 6px 6px 0;
    background: rgba(var(--rd-bad-rgb), 0.07);

    pre {
      max-height: 120px;
      margin: 6px 0 0;
      overflow: auto;
      color: var(--text-secondary);
      font-size: 12px;
      white-space: pre-wrap;
      word-break: break-all;
    }
  }

  .rd-msg-line {
    color: var(--rd-bad-text);
    font-size: 12px;
    font-weight: 600;
    word-break: break-all;
  }

  // ── 执行过程：竖向时间线 ─────────────────────────────
  .rd-flow {
    margin: 0 14px 12px 60px;
    padding: 2px 0 0;
  }

  .rd-step {
    position: relative;
    padding: 0 0 14px 22px;
    --step: var(--rd-ok);
    --step-text: var(--rd-ok-text);
    --step-rgb: var(--rd-ok-rgb);

    &.failed,
    &.error {
      --step: var(--rd-bad);
      --step-text: var(--rd-bad-text);
      --step-rgb: var(--rd-bad-rgb);
    }

    &.skipped {
      --step: var(--rd-skip);
      --step-text: var(--rd-skip-text);
      --step-rgb: var(--rd-skip-rgb);
    }

    // 节点间的连线
    &::before {
      content: '';
      position: absolute;
      top: 14px;
      bottom: 0;
      left: 5px;
      width: 2px;
      border-radius: 1px;
      background: rgba(var(--fg-rgb), 0.1);
    }

    &:last-child {
      padding-bottom: 0;

      &::before {
        display: none;
      }
    }
  }

  .rd-step-dot {
    position: absolute;
    top: 5px;
    left: 0;
    width: 12px;
    height: 12px;
    border: 2px solid var(--step);
    border-radius: 50%;
    background: var(--bg-card);
  }

  .rd-step-head {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 22px;
    margin-bottom: 6px;
  }

  .rd-step-name {
    font-size: 13px;
    font-weight: 600;
  }

  .rd-step-tag {
    padding: 0 6px;
    border-radius: 4px;
    background: rgba(var(--step-rgb), 0.12);
    color: var(--step-text);
    font-size: 11px;
    font-weight: 600;
    line-height: 18px;
  }

  .rd-log {
    max-height: 300px;
    margin: 0;
    padding: 8px 12px;
    overflow: auto;
    border: 1px solid var(--border-color);
    border-radius: 6px;
    background: var(--rd-code-bg);
    color: var(--text-secondary);
    font-family: var(--font-mono, ui-monospace, Consolas, monospace);
    font-size: 12px;
    line-height: 1.6;
    white-space: pre-wrap;
    word-break: break-word;

    :deep(.log-success) {
      color: var(--rd-ok-text);
      font-weight: 600;
    }

    :deep(.log-running) {
      color: var(--hue-blue-text);
    }

    :deep(.log-error) {
      color: var(--rd-bad-text);
      font-weight: 600;
    }

    :deep(.log-info) {
      color: var(--text-muted);
    }
  }

  .rd-shot {
    margin-top: 14px;
    padding: 10px;
    border: 1px solid var(--border-color);
    border-radius: 8px;
    background: var(--rd-code-bg);

    img {
      display: block;
      max-width: 100%;
      border: 1px solid var(--border-color);
      border-radius: 6px;
    }
  }

  .rd-shot-head {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-bottom: 8px;
    font-size: 12px;
    font-weight: 600;

    .anticon {
      color: var(--rd-bad);
    }
  }

  @media (max-width: 900px) {
    .rd-hero {
      flex-direction: column;
      align-items: stretch;
    }

    .rd-ring {
      align-self: center;
    }

    .rd-stats {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
