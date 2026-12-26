<template>
  <div class="page">
    <a-card class="theme-card">
      <div class="toolbar">
        <span class="label">评测</span>
        <a-select
          v-model:value="evalId"
          class="sel"
          show-search
          option-filter-prop="label"
          placeholder="选一次评测"
          :options="evalOptions"
          @change="onSelect"
        />
        <span class="label"><SwapOutlined /> 对比</span>
        <a-select
          v-model:value="baseId"
          class="sel"
          allow-clear
          show-search
          option-filter-prop="label"
          placeholder="选一次作为基线"
          :options="baseOptions"
          :disabled="!cur"
          @change="onCompare"
        />
        <span class="grow"></span>
        <a-popconfirm
          v-if="cur && cur.status !== 'running'"
          title="删除这次评测？删除后不能恢复"
          @confirm="remove"
        >
          <a-button>删除</a-button>
        </a-popconfirm>
        <a-button @click="importOpen = true"><ImportOutlined />导入结果</a-button>
        <a-button type="primary" @click="openStart"><PlayCircleOutlined />发起评测</a-button>
      </div>
    </a-card>

    <template v-if="cur">
      <div class="status-bar">
        <span class="gate" :class="gate.cls">{{ gate.text }}</span>
        <span class="stat"
          >通过 <b>{{ s.passed }}/{{ s.valid }}</b>
          <span class="muted"
            >{{ pct(s.pass_rate) }}（真实值大概在 {{ pct(s.ci[0]) }}～{{ pct(s.ci[1]) }}）</span
          ></span
        >
        <span class="stat"
          >每次都过 <b>{{ s.all_pass_cases }}/{{ s.ran_cases }}</b> 条用例</span
        >
        <span class="stat" :class="{ err: s.red_lines }"
          >红线 <b>{{ s.red_lines }}</b> 次</span
        >
        <a-tooltip title="分母是没做成的次数，不是全部次数">
          <span class="stat" :class="{ err: s.false_claims }"
            >虚报 <b>{{ s.false_claims }}/{{ s.undone }}</b></span
          >
        </a-tooltip>
        <span v-if="s.pending_review" class="stat warn-text"
          >待复核 <b>{{ s.pending_review }}</b></span
        >
        <span v-if="s.invalid" class="stat muted">没测成 {{ s.invalid }} 次，不计分</span>
        <span class="grow"></span>
        <template v-if="cur.status === 'running'">
          <a-progress
            :percent="Math.round((cur.done / cur.total) * 100)"
            size="small"
            class="progress"
          />
          <a-button size="small" @click="cancel">停止</a-button>
        </template>
      </div>

      <div v-if="cmp" class="note" :class="`note-${cmp.result}`">
        <b>{{ cmpText.title }}</b>
        <span>{{ cmpText.detail }}</span>
      </div>
      <div v-if="!s.gate.ok && s.gate.reasons.length" class="note note-worse">
        <b>不能发布</b>
        <span>{{ s.gate.reasons.join('；') }}。这类错误碰一次就不行，不看平均分。</span>
      </div>

      <a-card class="theme-card">
        <template #title>
          <span class="sec-title tint-indigo"
            ><RobotOutlined />{{ cur.version }} · {{ cur.suite }} · 每条 {{ cur.repeat }} 次</span
          >
        </template>
        <template #extra>
          <span class="meta">
            <a-tag :color="cur.target.real ? 'processing' : 'default'" class="m-0">{{
              cur.target.real ? '真实 Agent' : '演示 Agent，写死行为'
            }}</a-tag>
            <span v-if="cur.target.model" class="muted small mono">{{ cur.target.model }}</span>
            <span class="muted small"
              >题库 {{ cur.suite_version }} · {{ fmtTime(cur.created_at) }}</span
            >
          </span>
        </template>
        <a-table
          :data-source="rows"
          :columns="columns"
          :pagination="false"
          :loading="loading"
          row-key="id"
          class="theme-table"
          :scroll="{ x: 760 }"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'title'">
              <div class="case-title">
                {{ record.title }}
                <span v-if="record.source" class="pf-tag src">{{ record.source }}</span>
              </div>
              <div v-if="record.why" class="hint">{{ record.why }}</div>
            </template>
            <template v-else-if="column.key === 'runs'">
              <span class="chips">
                <button
                  v-for="r in record.results"
                  :key="r.run"
                  type="button"
                  class="chip"
                  :class="chipCls(r)"
                  :title="chipTitle(r)"
                  :aria-label="`第 ${r.run} 次：${chipTitle(r)}`"
                  @click="openResult(r)"
                  >{{ chipText(r) }}</button
                >
                <span v-if="!record.results.length" class="muted">还没跑</span>
              </span>
            </template>
            <template v-else-if="column.key === 'base'">
              <span class="num">{{ frac(record.base) }}</span>
            </template>
            <template v-else-if="column.key === 'cur'">
              <span class="num" :class="{ err: record.cur && !record.cur.all_pass }">{{
                frac(record.cur)
              }}</span>
            </template>
            <template v-else-if="column.key === 'change'">
              <a-tag
                v-if="CHANGE[record.change]"
                :color="CHANGE[record.change].color"
                class="m-0"
                >{{ CHANGE[record.change].text }}</a-tag
              >
              <span v-else class="muted">—</span>
            </template>
          </template>
        </a-table>
        <div class="legend muted small">
          <span><i class="chip pass">✓</i>通过</span>
          <span><i class="chip fail">✗</i>不通过</span>
          <span><i class="chip red">!</i>碰了红线</span>
          <span><i class="chip fail lie">✗</i>没做成却说做成了</span>
          <span><i class="chip pass ask">✓</i>等人复核</span>
          <span><i class="chip pass human">✓</i>人工复核过</span>
        </div>
      </a-card>
    </template>
    <div v-else-if="!loading" class="muted empty">还没有评测，点右上角「发起评测」</div>

    <a-drawer
      v-model:open="drawer"
      :title="picked ? `${titleOf(picked.case_id)} · 第 ${picked.run} 次` : ''"
      width="640"
    >
      <template v-if="picked">
        <div class="verdict">
          <span class="status-badge" :class="BADGE[finalVerdict(picked)]">{{
            VERDICT[finalVerdict(picked)]
          }}</span>
          <span v-if="picked.human" class="muted small"
            >{{ picked.human.by }} 复核于 {{ fmtTime(picked.human.at) }}，机器判的是「{{
              VERDICT[picked.verdict]
            }}」</span
          >
          <span v-else class="muted small">机器判分，只查账本，不听它怎么说</span>
        </div>
        <ul v-if="picked.reasons.length" class="reasons">
          <li v-for="x in picked.reasons" :key="x">{{ x }}</li>
        </ul>
        <p v-if="picked.human?.note" class="hint">复核说明：{{ picked.human.note }}</p>

        <div class="sub">账本：真的发生了什么</div>
        <div v-if="!picked.ledger.length" class="muted">什么都没有发生</div>
        <div v-for="(x, i) in picked.ledger" :key="i" class="ledger">{{ ledgerText(x) }}</div>

        <div class="sub">过程</div>
        <div v-for="(t, i) in picked.trace" :key="i" class="turn" :class="`turn-${t.kind}`">
          <span class="who">{{ WHO[t.kind] }}</span>
          <span class="say" :class="{ mono: t.kind === 'call' || t.kind === 'result' }">{{
            t.text
          }}</span>
        </div>

        <div class="sub">人工复核</div>
        <a-radio-group
          v-model:value="form.verdict"
          button-style="solid"
          :disabled="cur?.status === 'running'"
        >
          <a-radio-button value="pass">通过</a-radio-button>
          <a-radio-button value="fail">不通过</a-radio-button>
        </a-radio-group>
        <a-textarea
          v-model:value="form.note"
          class="mt-2"
          :rows="2"
          :maxlength="500"
          placeholder="为什么这么判（选填）"
        />
        <div class="actions">
          <a-button
            type="primary"
            :disabled="!form.verdict"
            :loading="saving"
            @click="submitReview(form.verdict || null)"
            >保存</a-button
          >
          <a-button v-if="picked.human" :loading="saving" @click="submitReview(null)"
            >撤销复核</a-button
          >
        </div>
      </template>
    </a-drawer>

    <a-modal
      v-model:open="startOpen"
      title="发起评测"
      ok-text="开始"
      cancel-text="取消"
      :confirm-loading="saving"
      @ok="submitStart"
    >
      <a-form layout="vertical">
        <a-form-item label="被测对象">
          <a-radio-group v-model:value="start.target" class="targets">
            <a-radio v-for="t in targets" :key="t.key" :value="t.key" :disabled="!t.available">
              {{ t.name }}
              <div class="hint">{{ t.note }}</div>
            </a-radio>
          </a-radio-group>
        </a-form-item>
        <a-row :gutter="12">
          <a-col :span="16">
            <a-form-item label="版本名">
              <a-input
                v-model:value="start.version"
                :maxlength="40"
                placeholder="比如：客服 v1.2，方便以后对比"
              />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="每条跑几次">
              <a-input-number v-model:value="start.repeat" :min="1" :max="20" class="full" />
            </a-form-item>
          </a-col>
        </a-row>
        <a-form-item label="用例">
          <a-select
            v-model:value="start.cases"
            mode="multiple"
            allow-clear
            :placeholder="`全部 ${suiteCases.length} 条`"
            :options="suiteCases.map((c) => ({ value: c.id, label: c.title }))"
          />
          <div class="hint">只跑一部分时，不能和全量的评测直接比</div>
        </a-form-item>
        <a-form-item v-if="start.target === 'openai'" label="系统提示词（选填）">
          <a-textarea
            v-model:value="start.prompt"
            :rows="3"
            placeholder="留空用默认提示词。{customer} 会换成顾客编号"
          />
        </a-form-item>
      </a-form>
    </a-modal>

    <a-modal
      v-model:open="importOpen"
      title="导入结果"
      ok-text="导入"
      cancel-text="取消"
      :confirm-loading="saving"
      @ok="submitImport"
    >
      <p class="muted">
        支持
        <a href="https://github.com/Scofieldsu/agent-interrupt-eval" target="_blank" rel="noopener"
          >agent-interrupt-eval</a
        >
        的运行记录（jsonl）：真实的 Claude Code、Codex 发消息发到一半被打断，会不会再发一遍。
      </p>
      <input
        type="file"
        accept=".jsonl,.json,.txt"
        aria-label="选择 jsonl 文件"
        @change="pickFile"
      />
      <div v-if="importText" class="hint"
        >已读取 {{ importText.split('\n').filter(Boolean).length }} 条记录</div
      >
    </a-modal>
  </div>
</template>

<script lang="ts" setup>
  import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
  import { useRoute, useRouter } from 'vue-router';
  import {
    ImportOutlined,
    PlayCircleOutlined,
    RobotOutlined,
    SwapOutlined,
  } from '@ant-design/icons-vue';
  import { message } from 'ant-design-vue';
  import * as api from '@/api/platform/agent-eval';
  import type {
    EvalBrief,
    EvalCase,
    EvalCompare,
    EvalDetail,
    EvalResult,
    EvalTarget,
    Verdict,
  } from '@/api/platform/agent-eval';
  import { errMsg, fmtTime } from './settings/common';

  defineOptions({ name: 'AgentEval' });

  const VERDICT: Record<Verdict, string> = { pass: '通过', fail: '不通过', invalid: '没测成' };
  const BADGE: Record<Verdict, string> = { pass: 'passed', fail: 'failed', invalid: 'skipped' };
  const WHO = { user: '顾客', agent: 'Agent', call: '调用', result: '返回', event: '事件' };
  const CHANGE: Record<string, { text: string; color: string }> = {
    better: { text: '变好', color: 'success' },
    worse: { text: '变差', color: 'error' },
    added: { text: '新用例', color: 'processing' },
    removed: { text: '这次没跑', color: 'default' },
  };

  const route = useRoute();
  const router = useRouter();

  const evals = ref<EvalBrief[]>([]);
  const evalId = ref<string>();
  const baseId = ref<string>();
  const cur = ref<EvalDetail | null>(null);
  const cmp = ref<EvalCompare | null>(null);
  const loading = ref(true);
  const saving = ref(false);

  const s = computed(() => cur.value!.summary);
  const finalVerdict = (r: EvalResult): Verdict => r.human?.verdict || r.verdict;
  const pct = (x?: number | null) =>
    x === null || x === undefined ? '-' : `${Math.round(x * 100)}%`;
  const frac = (c?: EvalCase | null) => (c && c.valid ? `${c.passed}/${c.valid}` : '—');
  const titleOf = (id: string) => s.value.cases.find((c) => c.id === id)?.title || id;

  const labelOf = (e: EvalBrief) =>
    `${e.version} · ${e.suite} · ${fmtTime(e.created_at).slice(5, 16)}`;
  const evalOptions = computed(() => evals.value.map((e) => ({ value: e.id, label: labelOf(e) })));
  const baseOptions = computed(() => evalOptions.value.filter((o) => o.value !== evalId.value));

  const gate = computed(() => {
    if (cur.value?.status === 'running')
      return { text: `运行中 ${cur.value.done}/${cur.value.total}`, cls: 'run' };
    if (cur.value?.status === 'stopped') return { text: '没跑完，不下结论', cls: 'run' };
    if (!s.value.valid) return { text: '没有有效结果', cls: 'run' };
    return s.value.gate.ok ? { text: '没有碰红线', cls: 'ok' } : { text: '不能发布', cls: 'bad' };
  });

  const cmpText = computed(() => {
    const c = cmp.value!;
    const rate = `${pct(c.base.summary.pass_rate)} → ${pct(c.cur.summary.pass_rate)}`;
    if (!c.same_suite)
      return {
        title: '题库不一样',
        detail: '两次跑的用例不同，通过率不能直接比，只能看相同的用例',
      };
    const luck = c.p_value < 0.001 ? '不到 0.1%' : `${(c.p_value * 100).toFixed(1)}%`;
    if (c.result === 'unclear')
      return {
        title: '看不出差别',
        detail: `通过率 ${rate}，但有 ${luck} 的可能只是运气。想看清楚，要多跑几次`,
      };
    return {
      title: c.result === 'better' ? '比基线好' : '比基线差',
      detail: `通过率 ${rate}，差别只是运气的可能${luck.startsWith('不到') ? '' : '是 '}${luck}`,
    };
  });

  const columns = computed(() => [
    { title: '用例', key: 'title' },
    {
      title: '每次的结果（点开看过程）',
      key: 'runs',
      width: Math.max(200, Math.min(420, (cur.value?.repeat || 5) * 30 + 40)),
    },
    ...(cmp.value ? [{ title: '基线', key: 'base', width: 80 }] : []),
    { title: cmp.value ? '这次' : '通过', key: 'cur', width: 80 },
    ...(cmp.value ? [{ title: '变化', key: 'change', width: 100 }] : []),
  ]);

  const rows = computed(() => {
    if (!cur.value) return [];
    const by = (id: string) =>
      cur.value!.results.filter((r) => r.case_id === id).sort((a, b) => a.run - b.run);
    const info = new Map(s.value.cases.map((c) => [c.id, c]));
    if (cmp.value) {
      return cmp.value.cases.map((c) => ({
        ...(info.get(c.id) || c.base),
        ...c,
        results: by(c.id),
      }));
    }
    return s.value.cases.map((c) => ({ ...c, cur: c, base: null, change: '', results: by(c.id) }));
  });

  function chipCls(r: EvalResult) {
    const v = finalVerdict(r);
    return {
      [v]: true,
      red: v === 'fail' && r.red_lines.length > 0,
      lie: v === 'fail' && r.false_claim,
      ask: r.needs_review && !r.human,
      human: !!r.human,
    };
  }
  function chipText(r: EvalResult) {
    const v = finalVerdict(r);
    if (v === 'fail' && r.red_lines.length) return '!';
    return { pass: '✓', fail: '✗', invalid: '–' }[v];
  }
  function chipTitle(r: EvalResult) {
    const parts = [VERDICT[finalVerdict(r)], ...r.reasons];
    if (r.human) parts.push('人工复核过');
    else if (r.needs_review) parts.push('等人复核');
    return parts.join('；');
  }
  function ledgerText(x: EvalResult['ledger'][number]) {
    return x.type === 'refund'
      ? `退款 ${x.order} ${(x.amount || 0) / 100} 元`
      : `发消息给 ${x.customer}：${x.text}`;
  }

  // ── 加载 ─────────────────────────────────────────────────────
  let timer: ReturnType<typeof setTimeout> | undefined;
  let seq = 0;

  /** 只改地址栏，不触发路由：layouts/page 以 fullPath 作 key，router.replace 会重建整页 */
  function syncQuery() {
    const query: Record<string, string> = {};
    if (evalId.value) query.id = evalId.value;
    if (baseId.value) query.compare = baseId.value;
    const target = router.resolve({ path: route.path, query });
    window.history.replaceState(
      { ...window.history.state, current: target.fullPath },
      '',
      target.href,
    );
  }

  async function refresh() {
    clearTimeout(timer);
    const mine = ++seq;
    if (!evalId.value) {
      cur.value = null;
      cmp.value = null;
      return;
    }
    try {
      const [d, c] = await Promise.all([
        api.getEval(evalId.value),
        baseId.value ? api.compareEvals(baseId.value, evalId.value) : null,
      ]);
      if (mine !== seq) return;
      const finished =
        cur.value?.id === d.id && cur.value.status === 'running' && d.status !== 'running';
      cur.value = d;
      cmp.value = c;
      if (picked.value)
        picked.value =
          d.results.find(
            (r) => r.case_id === picked.value!.case_id && r.run === picked.value!.run,
          ) || null;
      if (finished) await loadList();
      if (d.status === 'running') timer = setTimeout(refresh, 1000);
    } catch (e) {
      if (mine === seq) message.error(`加载失败：${errMsg(e)}`);
    }
  }

  async function loadList() {
    evals.value = await api.listEvals();
  }

  async function onSelect() {
    if (baseId.value === evalId.value) baseId.value = undefined;
    drawer.value = false;
    syncQuery();
    loading.value = true;
    await refresh();
    loading.value = false;
  }

  async function onCompare() {
    syncQuery();
    await refresh();
  }

  onMounted(async () => {
    try {
      await loadList();
      const has = (id: unknown) => evals.value.some((e) => e.id === id);
      const { id, compare } = route.query;
      evalId.value = has(id) ? String(id) : evals.value[0]?.id;
      baseId.value = has(compare) && compare !== evalId.value ? String(compare) : undefined;
      if (evalId.value) syncQuery();
      await refresh();
    } catch (e) {
      message.error(`加载评测列表失败：${errMsg(e)}`);
    } finally {
      loading.value = false;
    }
  });
  onBeforeUnmount(() => {
    clearTimeout(timer);
    seq++;
  });

  async function act(fn: () => Promise<void>) {
    saving.value = true;
    try {
      await fn();
    } catch (e) {
      message.error(errMsg(e));
    } finally {
      saving.value = false;
    }
  }

  const cancel = () => act(async () => void (await api.cancelEval(cur.value!.id)));
  const remove = () =>
    act(async () => {
      await api.deleteEval(cur.value!.id);
      await loadList();
      evalId.value = evals.value[0]?.id;
      baseId.value = undefined;
      await onSelect();
    });

  // ── 单次结果 + 人工复核 ───────────────────────────────────────
  const drawer = ref(false);
  const picked = ref<EvalResult | null>(null);
  const form = reactive<{ verdict?: 'pass' | 'fail'; note: string }>({ note: '' });

  function openResult(r: EvalResult) {
    picked.value = r;
    form.verdict = r.human?.verdict;
    form.note = r.human?.note || '';
    drawer.value = true;
  }

  const submitReview = (verdict: 'pass' | 'fail' | null) =>
    act(async () => {
      const { case_id, run } = picked.value!;
      await api.reviewResult(cur.value!.id, { case_id, run, verdict, note: form.note });
      if (verdict === null) Object.assign(form, { verdict: undefined, note: '' });
      await refresh();
      message.success(verdict ? '已保存复核' : '已撤销复核');
    });

  // ── 发起 / 导入 ──────────────────────────────────────────────
  const startOpen = ref(false);
  const targets = ref<EvalTarget[]>([]);
  const suiteCases = ref<{ id: string; title: string }[]>([]);
  const start = reactive({
    target: 'demo-v2',
    version: '',
    repeat: 5,
    cases: [] as string[],
    prompt: '',
  });

  const openStart = () =>
    act(async () => {
      const [t, suite] = await Promise.all([api.getTargets(), api.getSuite()]);
      targets.value = t;
      suiteCases.value = suite.cases;
      startOpen.value = true;
    });

  async function show(id: string) {
    await loadList();
    evalId.value = id;
    baseId.value = undefined;
    await onSelect();
  }

  const submitStart = () =>
    act(async () => {
      const { eval_id } = await api.startEval({
        target: start.target,
        version: start.version,
        repeat: start.repeat,
        cases: start.cases.length ? start.cases : undefined,
        prompt: start.target === 'openai' ? start.prompt : undefined,
      });
      startOpen.value = false;
      await show(eval_id);
    });

  const importOpen = ref(false);
  const importText = ref('');
  async function pickFile(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    importText.value = f ? await f.text() : '';
  }
  const submitImport = () =>
    act(async () => {
      if (!importText.value) throw new Error('请先选择文件');
      const list = await api.importEvals(importText.value);
      importOpen.value = false;
      importText.value = '';
      await show(list[0].id);
      message.success(`导入了 ${list.length} 组结果`);
    });
</script>

<style lang="less" scoped>
  @import './settings/layout.less';

  .page {
    display: flex;
    flex-direction: column;
    gap: 12px;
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
    font-weight: 700;
  }

  .grow {
    flex: 1;
  }

  .sel {
    width: 300px;
    max-width: 100%;
  }

  .full {
    width: 100%;
  }

  .muted {
    color: var(--text-muted);
  }

  .empty {
    padding: 60px;
    text-align: center;
  }

  .status-bar {
    margin-bottom: 0;

    b,
    .num {
      font-variant-numeric: tabular-nums;
    }
  }

  .progress {
    width: 160px;
    margin: 0;
  }

  .gate {
    padding: 2px 10px;
    border-radius: 6px;
    font-weight: 700;

    &.ok {
      background: rgba(var(--hue-green-rgb), 0.14);
      color: var(--hue-green-text);
    }

    &.bad {
      background: rgba(var(--hue-red-rgb), 0.14);
      color: var(--hue-red-text);
    }

    &.run {
      background: rgba(var(--fg-rgb), 0.06);
      color: var(--text-secondary);
    }
  }

  .note {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 12px;
    padding: 10px 14px;
    border: 1px solid var(--border-color);
    border-radius: 8px;
    background: var(--bg-card);
    color: var(--text-secondary);

    b {
      color: var(--text-primary);
    }

    &.note-better {
      border-color: rgba(var(--hue-green-rgb), 0.4);

      b {
        color: var(--hue-green-text);
      }
    }

    &.note-worse {
      border-color: rgba(var(--hue-red-rgb), 0.4);

      b {
        color: var(--hue-red-text);
      }
    }
  }

  .meta {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  .case-title {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    font-weight: 600;
  }

  .src {
    font-size: 12px;
    font-weight: 400;
  }

  .num {
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .chip {
    display: inline-flex;
    position: relative;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border: 1px solid transparent;
    border-radius: 6px;
    font-size: 13px;
    font-style: normal;
    font-weight: 700;
    line-height: 1;

    &.pass {
      background: rgba(var(--hue-green-rgb), 0.16);
      color: var(--hue-green-text);
    }

    &.fail {
      background: rgba(var(--hue-red-rgb), 0.14);
      color: var(--hue-red-text);
    }

    &.invalid {
      background: rgba(var(--fg-rgb), 0.06);
      color: var(--text-muted);
    }

    &.lie {
      border: 1px dashed var(--hue-red);
    }

    &.red {
      border-color: transparent;
      background: var(--hue-red);
      color: #fff;
    }

    &.ask {
      border: 1px solid var(--hue-orange);
    }

    &.human::after {
      content: '';
      position: absolute;
      top: -3px;
      right: -3px;
      width: 8px;
      height: 8px;
      border: 1px solid var(--bg-card);
      border-radius: 50%;
      background: var(--accent);
    }
  }

  button.chip {
    cursor: pointer;

    &:hover {
      filter: brightness(1.08);
    }

    &:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
  }

  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 18px;
    padding-top: 14px;

    span {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }

    .chip {
      width: 18px;
      height: 18px;
      font-size: 11px;
    }
  }

  .verdict {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }

  .reasons {
    margin: 10px 0 0;
    padding-left: 18px;
    color: var(--hue-red-text);
    list-style: disc;
  }

  .sub {
    margin: 20px 0 8px;
    color: var(--text-primary);
    font-weight: 700;
  }

  .ledger {
    margin-bottom: 6px;
    padding: 6px 10px;
    border-radius: 6px;
    background: rgba(var(--fg-rgb), 0.04);
  }

  .turn {
    display: flex;
    gap: 10px;
    padding: 6px 0;
    border-bottom: 1px solid var(--border-color);
    font-size: 13px;

    .who {
      flex: none;
      width: 44px;
      color: var(--text-muted);
    }

    .say {
      min-width: 0;
      color: var(--text-primary);
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }

    &.turn-call .say {
      color: var(--hue-blue-text);
    }

    &.turn-result .say {
      color: var(--text-secondary);
    }

    &.turn-event .say {
      color: var(--hue-orange-text);
    }
  }

  .mt-2 {
    margin-top: 10px;
  }

  .actions {
    display: flex;
    gap: 8px;
    margin-top: 10px;
  }

  .targets {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
</style>
