<template>
  <div class="page plan-page">
    <div class="plan-head">
      <span class="sec-title tint-blue"><SlidersOutlined />测试参数 — 各平台执行参数</span>
      <a-tag v-if="currentEnv" :color="currentEnv === 'dev' ? 'blue' : 'orange'">
        {{ currentEnv === 'dev' ? '开发环境' : '生产环境' }}
      </a-tag>
      <span class="head-hint">
        <ExclamationCircleOutlined />
        执行用例时，按勾选的平台读取对应列注入用例（覆盖用例默认值，留空则用用例自带默认）
      </span>
      <span class="grow"></span>
      <a-button :loading="loading" size="small" @click="reload">重新加载</a-button>
    </div>

    <!-- 字段 × 平台矩阵：一行一个参数，一列一个平台，方便横向对比 -->
    <div class="matrix-wrap">
      <table class="plan-matrix">
        <colgroup>
          <col class="field-col" />
          <col v-for="p in PLATFORMS" :key="p" />
        </colgroup>
        <thead>
          <tr>
            <th>参数</th>
            <th v-for="p in PLATFORMS" :key="p">
              <div class="pf-th">
                <span class="pf-tag" :class="`pf-${p}`">{{ platformName(p) }}</span>
                <a-tooltip v-if="changedCount(p)" :title="`${changedCount(p)} 处未保存`">
                  <span class="dirty-dot"></span>
                </a-tooltip>
                <span class="grow"></span>
                <a-button type="link" size="small" class="copy-btn" @click="openCopy(p)">
                  <CopyOutlined />复制到其他平台
                </a-button>
              </div>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="f in PLAN_FIELDS" :key="f.key">
            <th>
              <span class="field-label">{{ f.label }}</span>
              <a-tooltip v-if="FIELD_TIPS[f.key]" :title="FIELD_TIPS[f.key]">
                <QuestionCircleOutlined class="field-tip" />
              </a-tooltip>
            </th>
            <td v-for="p in PLATFORMS" :key="p" :class="{ changed: isChanged(p, f.key) }">
              <PlanFieldInput
                :field="f.key"
                :platform="p"
                :value="plan[p][f.key]"
                :shop="plan[p].shop"
                :opts="opts"
                :placeholder="CELL_PH[f.key]"
                @update:value="(v: string) => setField(p, f.key, v)"
              />
              <div v-if="f.key === 'version' && isStale(p)" class="latest-tip">
                <span>仓库最新 <b class="mono">{{ opts.latestVersion(p) }}</b></span>
                <a @click="setField(p, 'version', opts.latestVersion(p))">用最新版</a>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <StickySaveBar :dirty="dirty" :saving="saving" :count="dirtyCount" save-text="保存计划" @save="save" @discard="discard" />

    <a-modal
      v-model:open="copyOpen"
      :title="`把${platformName(copySource)}的参数复制到其他平台`"
      ok-text="复制"
      :ok-button-props="{ disabled: !copyTargets.length || !copyFields.length }"
      width="560px"
      @ok="applyCopy"
    >
      <a-form layout="vertical" class="copy-form">
        <a-form-item label="复制到">
          <a-checkbox-group v-model:value="copyTargets" :options="copyTargetOptions" />
        </a-form-item>
        <a-form-item label="复制哪些参数">
          <a-checkbox-group v-model:value="copyFields" class="copy-fields">
            <a-checkbox v-for="f in PLAN_FIELDS" :key="f.key" :value="f.key">
              {{ f.label }}
              <span class="copy-val">{{ plan[copySource]?.[f.key] || '（空）' }}</span>
            </a-checkbox>
          </a-checkbox-group>
        </a-form-item>
      </a-form>
      <div class="copy-hint">版本号、下载地址、店铺和 Agent 一般各平台不同，默认不勾选。复制后要点底部的「保存计划」才会生效。</div>
    </a-modal>
  </div>
</template>

<script lang="ts" setup>
  defineOptions({ name: 'TestPlan' });
  import { computed, onMounted, reactive, ref } from 'vue';
  import {
    CopyOutlined,
    ExclamationCircleOutlined,
    QuestionCircleOutlined,
    SlidersOutlined,
  } from '@ant-design/icons-vue';
  import { message } from 'ant-design-vue';
  import http from '@/api/platform/http';
  import { PLATFORMS, platformName } from './settings/common';
  import PlanFieldInput from './components/PlanFieldInput.vue';
  import StickySaveBar from './components/StickySaveBar.vue';
  import { PLAN_FIELDS, emptyPlan, planFieldLabel, usePlanOptions } from './components/planParams';
  import type { PlanFieldKey, PlatformPlan } from './components/planParams';
  import { confirmDiscard, useUnsavedGuard } from './composables/useUnsavedGuard';

  // 矩阵单元格窄，占位符用短句，完整说明放在行头的问号里
  const CELL_PH: Record<PlanFieldKey, string> = {
    version: '留空用用例默认',
    install_type: '留空用用例默认',
    download_url: '留空按平台及版本下载',
    target_machine: '留空自动选空闲机器',
    shop: '选择店铺',
    agent: '选择 Agent',
  };
  const FIELD_TIPS: Partial<Record<PlanFieldKey, string>> = {
    version: '选择或输入版本，如 2.0.1.2；候选来自版本仓库，最新上传的排在最前。留空用用例默认',
    download_url: '可选，留空则按平台及版本下载',
    target_machine: '可选，留空则自动回归时选空闲机器',
    agent: '候选随所选店铺变化；没选店铺时列出该平台全部 Agent',
  };
  const COPY_DEFAULT_FIELDS: PlanFieldKey[] = ['install_type', 'target_machine'];

  const opts = usePlanOptions();
  const loading = ref(false);
  const saving = ref(false);
  const planEnv = ref('');
  const currentEnv = computed(() => planEnv.value || opts.env.value);

  const clonePlan = (src: Record<string, PlatformPlan>) =>
    Object.fromEntries(PLATFORMS.map((p) => [p, { ...emptyPlan(), ...(src[p] || {}) }])) as Record<string, PlatformPlan>;

  // 各平台参数（模板里按 plan[平台] 访问）；saved 是上次读取 / 保存时的快照，用来算未保存的格子
  const plan = reactive<Record<string, PlatformPlan>>(clonePlan({}));
  const saved = ref<Record<string, PlatformPlan>>(clonePlan({}));

  const isChanged = (p: string, key: PlanFieldKey) => (plan[p]?.[key] ?? '') !== (saved.value[p]?.[key] ?? '');
  const changedCount = (p: string) => PLAN_FIELDS.filter((f) => isChanged(p, f.key)).length;
  const dirtyCount = computed(() => PLATFORMS.reduce((n, p) => n + changedCount(p), 0));
  const dirty = computed(() => dirtyCount.value > 0);

  useUnsavedGuard(dirty);

  function setField(p: string, key: PlanFieldKey, v: string) {
    plan[p][key] = v;
    if (key === 'shop') clearAgentIfInvalid(p);
  }

  // 切店铺后，若当前 agent 不在新店铺候选里则清空，便于重选；没有店铺配置时不动
  function clearAgentIfInvalid(p: string) {
    if (!plan[p].agent || !opts.hasShopOptions(p)) return;
    if (!opts.agentList(p, plan[p].shop).includes(plan[p].agent)) plan[p].agent = '';
  }

  /** 已填版本与版本仓库最新上传的版本不一致（与总览版本卡同一口径） */
  function isStale(p: string) {
    const latest = opts.latestVersion(p);
    const v = plan[p].version;
    return !!(v && latest && v !== latest);
  }

  async function load() {
    loading.value = true;
    try {
      const { data } = await http.get('/plan/');
      const p = data.plan || {};
      for (const pf of PLATFORMS) {
        Object.assign(plan[pf], emptyPlan(), p[pf] || {});
      }
      saved.value = clonePlan(plan);
      if (data.env) planEnv.value = data.env;
    } catch (e) {
      message.error('读取测试计划失败');
    } finally {
      loading.value = false;
    }
  }

  async function reload() {
    if (dirty.value && !(await confirmDiscard('重新加载会丢掉未保存的修改，确定吗？'))) return;
    await Promise.all([opts.loadOptions(), load()]);
    PLATFORMS.forEach((p) => opts.loadVersions(p));
  }

  function discard() {
    for (const p of PLATFORMS) Object.assign(plan[p], saved.value[p]);
  }

  async function save() {
    saving.value = true;
    try {
      const payload: Record<string, PlatformPlan> = {};
      for (const p of PLATFORMS) payload[p] = { ...plan[p] };
      const { data } = await http.put('/plan/', { plan: payload });
      if (data.success) {
        saved.value = clonePlan(payload);
        message.success(data.env ? `已保存 ${data.env} 环境测试计划` : '测试计划已保存');
      } else {
        message.error(data.error || '保存失败');
      }
    } catch (e: any) {
      message.error(e.response?.data?.error || '保存失败');
    } finally {
      saving.value = false;
    }
  }

  // ── 复制到其他平台 ──────────────────────────────────────
  const copyOpen = ref(false);
  const copySource = ref<string>(PLATFORMS[0]);
  const copyTargets = ref<string[]>([]);
  const copyFields = ref<PlanFieldKey[]>([]);
  const copyTargetOptions = computed(() =>
    PLATFORMS.filter((p) => p !== copySource.value).map((p) => ({ label: platformName(p), value: p })),
  );

  function openCopy(p: string) {
    copySource.value = p;
    copyTargets.value = PLATFORMS.filter((x) => x !== p);
    copyFields.value = [...COPY_DEFAULT_FIELDS];
    copyOpen.value = true;
  }

  function applyCopy() {
    const src = plan[copySource.value];
    for (const t of copyTargets.value) {
      for (const key of copyFields.value) plan[t][key] = src[key];
      if (copyFields.value.includes('shop') && !copyFields.value.includes('agent')) clearAgentIfInvalid(t);
    }
    const fields = PLAN_FIELDS.filter((f) => copyFields.value.includes(f.key)).map((f) => planFieldLabel(f.key));
    message.success(
      `已把${fields.join('、')}复制到${copyTargets.value.map(platformName).join('、')}，保存后生效`,
    );
    copyOpen.value = false;
  }

  onMounted(async () => {
    await opts.loadOptions();
    await load();
    // 版本候选一次拉齐，用于判断是否落后于仓库最新包
    PLATFORMS.forEach((p) => opts.loadVersions(p));
  });
</script>

<style lang="less" scoped>
  @import './settings/layout.less';

  .plan-page {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .plan-head {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 12px;
    align-items: center;
  }

  .head-hint {
    display: inline-flex;
    gap: 6px;
    align-items: center;
    color: var(--text-secondary);
    font-size: 12px;

    .anticon {
      color: var(--hue-blue-text);
    }
  }

  .grow {
    flex: 1;
  }

  .matrix-wrap {
    overflow-x: auto;
    border: 1px solid var(--border-color);
    border-radius: 8px;
    background: var(--bg-card);
  }

  .plan-matrix {
    width: 100%;
    min-width: 980px;
    border-spacing: 0;
    border-collapse: separate;
    table-layout: fixed;

    col.field-col {
      width: 112px;
    }

    th,
    td {
      padding: 10px 12px;
      border-bottom: 1px solid var(--border-light);
      text-align: left;
      vertical-align: top;
    }

    th + th,
    td {
      border-left: 1px solid var(--border-light);
    }

    thead th {
      padding-block: 8px;
      background: var(--bg-card-alt);
      color: var(--text-primary);
      font-weight: 600;
    }

    tbody th {
      color: var(--text-secondary);
      font-weight: 500;
      line-height: 32px;
      white-space: nowrap;
    }

    tbody tr:last-child > * {
      border-bottom: none;
    }

    td.changed {
      background: rgba(var(--hue-orange-rgb), 0.06);
      box-shadow: inset 2px 0 0 var(--hue-orange);
    }
  }

  .pf-th {
    display: flex;
    gap: 6px;
    align-items: center;
    min-width: 0;
  }

  .copy-btn {
    padding-inline: 4px;
    font-weight: 400;
  }

  .dirty-dot {
    display: inline-block;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--hue-orange);
  }

  .field-tip {
    margin-left: 4px;
    color: var(--text-muted);
    cursor: help;
  }

  .latest-tip {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 8px;
    align-items: center;
    margin-top: 4px;
    color: var(--hue-orange-text);
    font-size: 12px;

    b {
      font-weight: 600;
    }
  }

  .copy-fields {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px 12px;
    width: 100%;

    :deep(.ant-checkbox-wrapper) {
      min-width: 0;
      margin-inline-start: 0;
    }
  }

  .copy-val {
    display: inline-block;
    max-width: 150px;
    margin-left: 4px;
    overflow: hidden;
    vertical-align: bottom;
    color: var(--text-muted);
    font-size: 12px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .copy-hint {
    color: var(--text-secondary);
    font-size: 12px;
  }
</style>
