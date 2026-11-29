<template>
  <div class="page">
    <!-- 步骤 ① 执行位置 + 测试任务名称 + ④ 执行选中 -->
    <a-card class="theme-card">
      <div class="toolbar">
        <span class="sec-title tint-blue"><FormOutlined />① 任务信息</span>
        <a-input
          v-model:value="taskName"
          placeholder="可选，留空自动按平台-版本-日期生成"
          style="width: 260px"
        />

        <a-divider type="vertical" />

        <!-- 执行位置：本机 / 远程机器（统一执行入口） -->
        <a-radio-group v-model:value="runScope">
          <a-radio value="local">本机</a-radio>
          <a-radio value="remote">远程机器</a-radio>
        </a-radio-group>
        <a-select
          v-if="runScope === 'remote'"
          v-model:value="targetMachine"
          placeholder="选择空闲的执行机器"
          style="width: 240px"
        >
          <a-select-option
            v-for="m in remoteMachines"
            :key="m.ip"
            :value="m.ip"
            :disabled="!m.idle"
          >
            {{ machineName(m) }} - {{ m.ip }} - {{ m.current_task ? '运行中' : isMachineOnline(m) ? '空闲' : '离线' }}
          </a-select-option>
        </a-select>

        <span v-if="runScope === 'local'" class="hint">
          本机：勾选用例后自动按其所属平台分组执行，并应用对应测试计划参数。
        </span>
      </div>

      <!-- 平台 + 该平台的测试计划参数预览（切平台后自动带出） -->
      <div class="plan-preview">
        <div class="plan-row">
          <span class="plan-label">平台</span>
          <PlatformSelect :value="selPlatform" :show-all="false" @update:value="onPlatformSelect" />
          <template v-if="previewChips.length">
            <span
              v-for="c in previewChips"
              :key="c.key"
              class="plan-chip"
              :class="c.cls"
              :title="`${c.label}：${c.value}`"
            >
              {{ c.label }}：{{ c.value }}
            </span>
          </template>
          <span v-else class="plan-params">未配置测试计划参数（将用用例默认参数）</span>
          <a-tag v-if="overrideActive" color="orange" class="m-0">本次覆盖</a-tag>
          <router-link to="/test/params" class="plan-edit">去修改 →</router-link>
        </div>
      </div>

      <!-- 远程高级选项：仅对本次下发生效，字段与 /tasks/submit 一致 -->
      <a-collapse v-if="runScope === 'remote'" v-model:activeKey="advOpen" ghost class="adv-collapse">
        <a-collapse-panel key="adv">
          <template #header>
            <span class="adv-title"><SettingOutlined />高级选项</span>
            <span v-if="advSummary" class="adv-summary">· {{ advSummary }}</span>
          </template>
          <div class="adv-body">
            <a-checkbox v-model:checked="skipInstall">
              跳过客户端安装<span class="hint-sm">（沿用执行机上已装的版本）</span>
            </a-checkbox>
            <a-checkbox v-model:checked="keepAlive">
              保持客户端运行<span class="hint-sm">（执行结束后不退出客户端）</span>
            </a-checkbox>
            <a-checkbox :checked="overrideOn" @update:checked="setOverride">
              参数覆盖<span class="hint-sm">（只对本次任务生效，不改测试参数）</span>
            </a-checkbox>
          </div>
          <a-form v-if="overrideOn" layout="inline" class="override-form">
            <PlatformParamsForm
              v-model:value="overridePlan"
              :platform="selPlatform"
              :fields="['version', 'shop', 'agent']"
            />
          </a-form>
        </a-collapse-panel>
      </a-collapse>
    </a-card>

    <!-- 步骤 ② 过滤栏 -->
    <a-card class="theme-card filter-card">
      <template #title><span class="sec-title tint-blue"><FilterOutlined />② 筛选条件</span></template>
      <div class="filter-bar">
        <!-- Mark：点一下包含，再点一下排除（and not），第三下取消；只显示名称，说明在悬浮提示里 -->
        <div class="filter-group">
          <span class="filter-label">
            Mark
            <a-tooltip title="点一下包含，再点一下排除（排除的不执行，如排除 slow 跳过耗时长的用例），第三下取消">
              <QuestionCircleOutlined class="label-tip" />
            </a-tooltip>
          </span>
          <div class="mark-area">
            <div ref="markBox" class="mark-chips" :class="{ collapsed: !marksExpanded }">
              <a-tooltip
                v-for="m in displayMarks"
                :key="m.mark"
                :title="markTip(m)"
                :mouse-enter-delay="0.3"
              >
                <button
                  type="button"
                  class="mark-chip"
                  :class="markState(m.mark)"
                  @click="cycleMark(m.mark)"
                >
                  <CheckOutlined v-if="markState(m.mark) === 'include'" />
                  <StopOutlined v-else-if="markState(m.mark) === 'exclude'" />
                  {{ m.mark }}
                </button>
              </a-tooltip>
            </div>
            <a v-if="marksOverflow || marksExpanded" class="mark-more" @click="marksExpanded = !marksExpanded">
              <template v-if="marksExpanded">收起 <UpOutlined /></template>
              <template v-else>更多 <DownOutlined /></template>
            </a>
          </div>
        </div>

        <!-- 策略切换 + 批量操作 -->
        <div class="filter-actions">
          <a-radio-group v-model:value="filterMode" size="small" @change="onFilterChange">
            <a-radio-button value="AND" class="radio-and">交集(AND)</a-radio-button>
            <a-radio-button value="OR" class="radio-or">并集(OR)</a-radio-button>
          </a-radio-group>

          <span class="hit-count">命中 <strong>{{ filteredCases.length }}</strong> 个用例</span>

          <span v-if="filterMarks.length || excludeMarks.length" class="mark-summary">
            <template v-if="filterMarks.length">包含 {{ filterMarks.join('、') }}</template>
            <template v-if="excludeMarks.length">
              <span v-if="filterMarks.length" class="muted">｜</span>排除 {{ excludeMarks.join('、') }}
            </template>
            <a class="ml-1" @click="clearMarks">清除</a>
          </span>

          <a-button size="small" type="primary" @click="checkAllFiltered">全部勾选</a-button>
          <a-button size="small" @click="uncheckAllFiltered">全部取消</a-button>
        </div>
      </div>
    </a-card>

    <!-- 步骤 ③ 选择用例 -->
    <a-card class="theme-card grow">
      <template #title>
        <div class="hdr">
          <span class="sec-title tint-blue"><AppstoreOutlined />③ 选择用例</span>
          <a-button :loading="loadingCases" size="small" @click="reload"> 刷新 </a-button>
        </div>
      </template>

      <a-tree
        v-if="treeData.length"
        :tree-data="treeData"
        checkable
        v-model:checked-keys="checkedKeys"
        v-model:expanded-keys="expandedKeys"
        :field-names="{ title: 'label', key: 'id', children: 'children' }"
        class="case-tree"
        @check="onCheck"
        @expand="onExpand"
      >
        <template #title="node">
          <span class="tree-node" :class="node.type">
            <span class="node-label">{{ node.label }}</span>
            <a-tag
              v-if="node.type === 'platform' && !node.children?.length"
              color="default"
            >
              暂无用例
            </a-tag>
            <template v-if="node.type === 'case'">
              <a-tag
                v-for="m in (node.marks || [])"
                :key="m"
                color="blue"
                size="small"
                class="mark-tag"
              >{{ m }}</a-tag>
              <span v-if="node.doc" class="node-doc" :title="node.doc">
                {{ firstLine(node.doc) }}
              </span>
              <a-button
                v-if="node.hasScenarios && !node.scenariosLoaded"
                size="small"
                type="link"
                @click.stop="loadScenarios(node)"
              >
                展开子场景（{{ getFilteredScenarioCount(node.caseRef) }}）
              </a-button>
            </template>
            <template v-if="node.type === 'scenario'">
              <a-tag color="green" size="small">子场景</a-tag>
              <span v-if="node.className" class="node-class" :title="node.className">
                {{ node.className }}
              </span>
            </template>
          </span>
        </template>
      </a-tree>
      <div v-else class="muted pad">点「刷新」扫描 tests 目录</div>
    </a-card>

    <!-- 已选汇总 -->
    <a-card v-if="checkedCases.length" class="theme-card grow-fill">
      <template #title>
        <div class="hdr">
          <span class="sec-title tint-blue"><CheckSquareOutlined />已选用例（{{ checkedCases.length }}）</span>
          <a-button size="small" @click="clearChecked">清空</a-button>
        </div>
      </template>
      <a-table
        :data-source="checkedCases"
        :columns="summaryColumns"
        :pagination="false"
        :row-expandable="(r: any) => !!r.doc"
        row-key="path"
        bordered
        class="theme-table"
      >
        <template #expandedRowRender="{ record }">
          <div class="doc-expand">
            <span class="doc-expand__title">用例执行步骤（文件头部注释）</span>
            <span class="doc">{{ record.doc }}</span>
          </div>
        </template>
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'name'">
            <div class="case-name">{{ record.name }}</div>
            <div v-if="record.doc" class="case-doc-line" :title="firstLine(record.doc, 200)">
              {{ firstLine(record.doc, 60) }}
            </div>
            <div v-else class="case-doc-line">（无注释）</div>
          </template>
          <template v-else-if="column.key === 'marks'">
            <a-tag
              v-for="m in (record.scenario_marks || record.marks || [])"
              :key="m"
              color="blue"
              size="small"
            >{{ m }}</a-tag>
          </template>
          <template v-else-if="column.key === 'scenarios'">
            <template v-if="record._selectedScenarios?.length">
              <div class="scenario-chips">
                <span
                  v-for="(s, idx) in record._selectedScenarios"
                  :key="idx"
                  class="scenario-chip"
                  :title="`${s.paramId} | ${s.className || '(无类)'}`"
                >
                  {{ s.paramId }}
                </span>
              </div>
            </template>
            <span v-else class="muted">
              全部（{{ getFilteredScenarioCount(record) }}）
            </span>
          </template>
        </template>
      </a-table>
    </a-card>

    <!-- ④ 执行：固定在底部，勾选完用例不用滚回顶部 -->
    <div class="run-bar">
      <span class="run-bar__summary">
        <template v-if="checkedCases.length">
          已选 <strong>{{ checkedCases.length }}</strong> 个用例 · {{ platformLabel(selPlatform) }} ·
          {{ runScope === 'local' ? '本机' : targetMachine ? `远程 / ${machineLabel(targetMachine)}` : '远程（未选机器）' }}
          <template v-if="runScope === 'remote' && advSummary"> · {{ advSummary }}</template>
        </template>
        <template v-else>在上方勾选用例后从这里执行</template>
      </span>
      <a-button v-if="checkedCases.length" @click="clearChecked">清空</a-button>
      <a-button :disabled="!checkedCases.length" @click="saveAsSchedule">
        <ClockCircleOutlined />保存为定时任务
      </a-button>
      <a-button
        type="primary"
        :loading="running"
        :disabled="!checkedCases.length || (runScope === 'remote' && !targetMachine)"
        @click="run"
      >
        <CaretRightOutlined />④ 执行
      </a-button>
    </div>

    <!-- 执行确认弹窗 -->
    <a-modal
      v-model:open="confirmVisible"
      title="执行确认"
      width="680px"
      ok-text="确认执行"
      ok-type="primary"
      cancel-text="取消"
      @ok="confirmRun"
    >
      <div class="confirm-grid">
        <div class="confirm-row">
          <span class="confirm-label">执行范围</span>
          <span class="confirm-value">
            {{ runScope === 'local' ? '本机' : `远程 / ${machineLabel(targetMachine)}` }}
          </span>
        </div>
        <div v-if="runScope === 'remote'" class="confirm-row">
          <span class="confirm-label">机器备注</span>
          <span class="confirm-value">
            {{ machines.find(m => m.ip === targetMachine)?.label || '（未填写）' }}
          </span>
        </div>
        <div class="confirm-row">
          <span class="confirm-label">目标平台</span>
          <span class="confirm-value">{{ platformLabel(selPlatform) }} ({{ selPlatform }})</span>
        </div>
        <div class="confirm-row">
          <span class="confirm-label">筛选 Mark</span>
          <span class="confirm-value">
            <template v-if="filterMarks.length || excludeMarks.length">
              <template v-if="filterMarks.length">
                {{ filterMarks.join(', ') }} ({{ filterMode }})
              </template>
              <template v-if="excludeMarks.length">
                <span v-if="filterMarks.length" class="muted">｜</span>
                排除 {{ excludeMarks.join(', ') }}
              </template>
            </template>
            <span v-else class="muted">无</span>
          </span>
        </div>
        <div class="confirm-row">
          <span class="confirm-label">用例数</span>
          <span class="confirm-value strong">{{ confirmSummary.caseCount }}</span>
        </div>
        <div class="confirm-row">
          <span class="confirm-label">子场景数</span>
          <span class="confirm-value strong">{{ confirmSummary.scenarioCount }}</span>
        </div>
        <div v-if="runScope === 'remote' && checkedCases.some(c => c._selectedScenarios?.length)" class="confirm-row warn">
          <span class="confirm-label"></span>
          <span class="confirm-value hint">
            远程执行按整个用例文件下发，你勾选的子场景不生效
          </span>
        </div>
        <div v-if="previewChips.length" class="confirm-row">
          <span class="confirm-label">测试计划</span>
          <span class="confirm-value">
            <span v-for="c in previewChips" :key="c.key" class="plan-chip-mini">
              {{ c.label }}: {{ c.value }}
            </span>
            <a-tag v-if="overrideActive" color="orange">本次覆盖</a-tag>
          </span>
        </div>
        <div v-if="runScope === 'remote' && (skipInstall || keepAlive)" class="confirm-row">
          <span class="confirm-label">执行选项</span>
          <span class="confirm-value">
            <a-tag v-if="skipInstall">跳过客户端安装</a-tag>
            <a-tag v-if="keepAlive">保持客户端运行</a-tag>
          </span>
        </div>
      </div>
    </a-modal>
  </div>
</template>

<script lang="ts" setup>
  defineOptions({ name: 'Cases' });
  import { ref, computed, h, nextTick, onBeforeUnmount, onMounted, watch } from 'vue';
  import { useRoute, useRouter } from 'vue-router';
  import { message } from 'ant-design-vue';
  import {
    AppstoreOutlined,
    CaretRightOutlined,
    CheckOutlined,
    CheckSquareOutlined,
    ClockCircleOutlined,
    DownOutlined,
    FilterOutlined,
    FormOutlined,
    QuestionCircleOutlined,
    SettingOutlined,
    StopOutlined,
    UpOutlined,
  } from '@ant-design/icons-vue';
  import http from '@/api/platform/http';
  import { getMachinesList, isMachineOnline, machineName, submitTask } from '@/api/platform/distributed';
  import type { Machine, SubmitTaskRequest, TestPlan } from '@/api/platform/distributed';
  import { PLATFORM_OPTIONS, platformName } from './settings/common';
  import PlatformSelect from './settings/PlatformSelect.vue';
  import PlatformParamsForm from './components/PlatformParamsForm.vue';
  import { PRESELECT_KEY } from './components/reportDetail';
  import type { CasePreselect } from './components/reportDetail';

  const router = useRouter();
  const route = useRoute();

  const PLATFORMS = PLATFORM_OPTIONS;

  /** 跨页约定：本页写入，定时任务页读完即删 */
  const SCHEDULE_PREFILL_KEY = 'at-web.schedule.prefill';

  // ── 数据源 ──────────────────────────────────────────
  const allCases = ref<any[]>([]);          // 全部用例
  const modules = ref<any[]>([]);           // 模块
  const availableMarks = ref<any[]>([]);    // 可用 mark 列表（含描述+计数）
  const loadingCases = ref(false);
  const loadingModules = ref(false);

  // ── 子场景缓存 ────────────────────────────────────
  // { [casePath]: { scenarios: [{param_id, nodeid}], loaded: bool } }
  const scenariosCache = ref<Record<string, any>>({});
  const loadingScenarios = ref<Record<string, boolean>>({});
  // 按 mark 过滤时，缓存匹配的文件列表
  const markedFiles = ref<Record<string, string[]>>({});
  const loadingMarkedFiles = ref(false);

  // ── 勾选状态 ────────────────────────────────────────
  const checkedCases = ref<any[]>([]);      // 当前勾选的用例对象
  const checkedKeys = ref<any[]>([]);
  const expandedKeys = ref<any[]>([]);

  // ── 过滤状态 ────────────────────────────────────────
  // 平台单选：默认平台A，切换后用例树与测试参数只针对该平台
  const selPlatform = ref('platform_a');
  const filterMarks = ref<string[]>([]);
  const filterMode = ref<'AND' | 'OR'>('AND');
  // 排除 mark（and not）：带这些 mark 的用例/子场景不显示、不执行
  const excludeMarks = ref<string[]>([]);

  // ── 执行状态 ────────────────────────────────────────
  const running = ref(false);
  const taskName = ref('');
  const plan = ref<any>({});

  // ── 执行位置：本机 / 远程机器（统一执行入口）──────────────
  const runScope = ref<'local' | 'remote'>('remote'); // 默认远程执行
  const machines = ref<Machine[]>([]);
  const targetMachine = ref<string | undefined>(undefined); // 默认为空，不自动选中

  /** 远程执行可选机器：排除本机（本机走「本机」执行位置） */
  const remoteMachines = computed(() => machines.value.filter((m) => !m.is_local));

  // ── 二次确认弹窗 ────────────────────────────────────
  const confirmVisible = ref(false);

  // ── 远程高级选项（/tasks/submit 读取这些字段）──
  const advOpen = ref<string[]>([]);
  const skipInstall = ref(false);
  const keepAlive = ref(false);
  const overrideOn = ref(false);
  const overridePlan = ref<Record<string, any>>({});
  const overrideActive = computed(() => runScope.value === 'remote' && overrideOn.value);

  const advSummary = computed(() =>
    [skipInstall.value && '跳过安装', keepAlive.value && '保持运行', overrideOn.value && '参数覆盖']
      .filter(Boolean)
      .join(' · '),
  );

  /** 参数覆盖默认带出「测试参数」里当前平台的值 */
  function resetOverridePlan() {
    const cfg = plan.value[selPlatform.value] || {};
    overridePlan.value = { version: cfg.version || '', shop: cfg.shop || '', agent: cfg.agent || '' };
  }

  function setOverride(on: boolean) {
    overrideOn.value = on;
    if (on) resetOverridePlan();
  }

  /** 弹窗汇总：选中用例数 / 子场景数（考虑当前 mark 筛选） */
  const confirmSummary = computed(() => {
    const caseCount = checkedCases.value.length;
    // 总场景数 = 每个用例的已选场景数之和（没勾子场景时按场景总数算）
    let scenarioCount = 0;
    for (const c of checkedCases.value) {
      if (c._selectedScenarios?.length) {
        scenarioCount += c._selectedScenarios.length;
      } else {
        scenarioCount += effectiveScenarioCount(c);
      }
    }
    return { caseCount, scenarioCount };
  });

  // 执行步骤（文件头部注释）放在展开行里，用例列只显示第一行
  const summaryColumns = [
    { title: '用例', dataIndex: 'name', key: 'name', width: 300 },
    { title: '所属模块', dataIndex: 'directory', key: 'directory', width: 140 },
    { title: 'Mark', key: 'marks', width: 220 },
    { title: '已选子场景', key: 'scenarios' },
  ];

  // 可展示的 mark 列表（排除平台 mark，平台已由独立过滤栏处理）
  const displayMarks = computed(() => {
    const platformValues = new Set(PLATFORMS.map((p) => p.value));
    return availableMarks.value.filter((m) => !platformValues.has(m.mark));
  });

  function markTip(m: { desc?: string; count?: number }) {
    const parts = [m.desc, m.count !== undefined ? `${m.count} 个用例文件` : ''].filter(Boolean);
    return parts.join(' · ') || undefined;
  }

  // Mark 默认折叠成两行（高度见 .mark-chips.collapsed），超出时才显示「更多」
  const markBox = ref<HTMLElement>();
  const marksExpanded = ref(false);
  const marksOverflow = ref(false);
  let markObserver: ResizeObserver | undefined;

  function measureMarks() {
    const el = markBox.value;
    if (!el || marksExpanded.value) return;
    marksOverflow.value = el.scrollHeight > el.clientHeight + 2;
  }

  watch(displayMarks, () => nextTick(measureMarks));
  watch(marksExpanded, (open) => {
    if (!open) nextTick(measureMarks);
  });

  function clearMarks() {
    filterMarks.value = [];
    excludeMarks.value = [];
    onFilterChange();
  }

  const filteredCases = computed(() => {
    // 未选平台且无任何 mark 筛选时显示 0 个用例，避免初进页面误以为全部选中
    if (!selPlatform.value && filterMarks.value.length === 0 && excludeMarks.value.length === 0) {
      return [];
    }

    let result = [...allCases.value];

    // 平台过滤（单选：只保留当前平台用例）
    if (selPlatform.value) {
      result = result.filter((c) => c.platform === selPlatform.value);
    }

    // 排除：用例的 mark 池（文件级 + 场景级）命中任一排除 mark 则整个剔除
    if (excludeMarks.value.length > 0) {
      result = result.filter((c) => {
        const pool = new Set<string>([
          ...(c.marks || []),
          ...(c.scenario_marks || []),
        ]);
        return !excludeMarks.value.some((m) => pool.has(m));
      });
    }

    // Mark 过滤：文件级 mark 与场景级 mark（scenario_marks）合并判断；
    // 后端没给 scenario_marks 时，用 /cases/with-mark 的文件列表兜底
    if (filterMarks.value.length > 0) {
      const allMarkFiles = new Set<string>();
      for (const mark of filterMarks.value) {
        for (const fp of (markedFiles.value[mark] || [])) {
          allMarkFiles.add(fp);
        }
      }

      result = result.filter((c) => {
        const pool = new Set<string>([
          ...(c.marks || []),
          ...(c.scenario_marks || []),
        ]);
        const hit = filterMode.value === 'AND'
          ? filterMarks.value.every((m) => pool.has(m))
          : filterMarks.value.some((m) => pool.has(m));
        if (hit) return true;
        return allMarkFiles.size > 0 ? allMarkFiles.has(c.path) : false;
      });
    }

    return result;
  });

  /** 用例的参数化场景总数：优先后端给的 scenario_count，其次场景名列表长度 */
  function scenarioTotal(c: any): number {
    return c?.scenario_count ?? c?.scenarios?.length ?? 0;
  }

  /** 当前筛选下，一个用例实际会命中的子场景数（未加载子场景时用总数兜底） */
  function effectiveScenarioCount(c: any) {
    const cache = scenariosCache.value[`case:${c.path}`];
    if (cache?.loaded && cache.scenarios?.length) {
      return filterScenarios(cache.scenarios).filter((s: any) => s.param_id).length;
    }
    return scenarioTotal(c);
  }

  // 过滤命中的用例 ID 集合（用于批量勾选）
  const filteredCaseIds = computed(() => {
    const ids = new Set<string>();
    for (const c of filteredCases.value) {
      ids.add(`case:${c.path}`);
    }
    return ids;
  });

  // ── 构建树（仅显示过滤命中的用例）─────────────────────
  const treeData = computed(() => {
    const byPlatform: any = {};
    for (const c of allCases.value) {
      const pf = c.platform || 'debug';
      (byPlatform[pf] = byPlatform[pf] || []).push(c);
    }

    const KNOWN: string[] = PLATFORMS.map((p) => p.value);
    // 平台单选：只构建当前平台的节点（含未注册平台的兜底名）
    const platformKeys = selPlatform.value
      ? [selPlatform.value].filter((p) => byPlatform[p])
      : [
          ...KNOWN.filter((p) => byPlatform[p]),
          ...Object.keys(byPlatform).filter((p) => !KNOWN.includes(p)),
        ];

    return platformKeys.map((pf) => {
      const childCases = (byPlatform[pf] || [])
        .filter((c: any) => filteredCaseIds.value.has(`case:${c.path}`))
        .map((c: any) => {
          const caseId = `case:${c.path}`;
          const cache = scenariosCache.value[caseId];
          const children: any[] = [];
          if (cache?.loaded && cache.scenarios?.length) {
            // 按当前 Mark 筛选过滤子场景（场景级 marks 由后端场景索引提供）
            const visible = filterScenarios(cache.scenarios);
            for (const s of visible) {
              if (!s.param_id) continue;
              children.push({
                // id 带 class_name：不同测试类下的同名 param_id 才不会撞 key
                id: scenarioNodeId(c.path, s),
                label: s.param_id,
                type: 'scenario',
                casePath: c.path,
                paramId: s.param_id,
                className: s.class_name || '',
                scenarioMarks: s.marks || [],
                nodeid: s.nodeid || '',
              });
            }
          }
          return {
            id: caseId,
            label: c.name,
            type: 'case',
            doc: c.doc,
            directory: c.directory,
            marks: c.marks,
            caseRef: c,
            scenariosLoaded: !!cache?.loaded,
            // 0/1 个场景表示没有可展开的子场景，不渲染「展开子场景」按钮
            hasScenarios: scenarioTotal(c) > 1,
            children: children.length ? children : undefined,
          };
        });
      return {
        id: `plat:${pf}`,
        label: pf,
        type: 'platform',
        children: childCases,
      };
    });
  });

  function platformLabel(value: any) {
    return platformName(String(value || ''));
  }

  function machineLabel(ip?: string) {
    const m = machines.value.find((m) => m.ip === ip);
    return (m && machineName(m)) || ip || '未选择';
  }

  // ── 子场景：唯一 key、mark 过滤 ───────────────────────
  /** 场景节点 id：必须含 class_name，否则同名 param_id 会撞 key */
  function scenarioNodeId(casePath: string, s: any) {
    return `scenario:${casePath}:${s.class_name || '-'}:${s.param_id}`;
  }

  /**
   * 按当前 Mark 勾选过滤场景列表。
   * 场景级 marks 由后端场景索引提供，AND=全部命中，OR=任一命中。
   */
  function filterScenarios(scenarios: any[]) {
    const sel = filterMarks.value;
    const exc = excludeMarks.value;
    if (!sel?.length && !exc?.length) return scenarios;
    return scenarios.filter((s: any) => {
      const marks: string[] = s.marks || [];
      // 排除优先：带排除 mark 的子场景直接隐藏
      if (exc.length && exc.some((m: string) => marks.includes(m))) return false;
      if (!sel?.length) return true;
      // 场景没有单独的 mark 时继承所属用例文件的 mark（用例已通过上层筛选）
      if (!marks.length) return true;
      return filterMode.value === 'AND'
        ? sel.every((m: string) => marks.includes(m))
        : sel.some((m: string) => marks.includes(m));
    });
  }

  /**
   * 构造提交用的 -m 表达式：
   * - 无排除 mark 时返回空串（继续提交 marks 列表，后端按 or 连接，保持原行为）
   * - 有排除 mark 时按包含模式拼 "(a and b) and not c"；后端 mark_expr
   *   优先于 marks 列表，排除语义才能传到执行端
   */
  function buildMarkExpr(): string {
    const pos = filterMarks.value;
    const neg = excludeMarks.value;
    if (!neg.length) return '';
    const parts: string[] = [];
    if (pos.length) {
      const joined = pos.join(filterMode.value === 'AND' ? ' and ' : ' or ');
      parts.push(pos.length > 1 ? `(${joined})` : joined);
    }
    for (const m of neg) parts.push(`not ${m}`);
    return parts.join(' and ');
  }

  /**
   * 获取用例在当前 mark 筛选下的可见子场景数量（用于「展开子场景」按钮）
   */
  function getFilteredScenarioCount(c: any): number {
    const cache = scenariosCache.value[`case:${c.path}`];
    if (cache?.loaded && cache.scenarios?.length) {
      return filterScenarios(cache.scenarios).filter((s: any) => s.param_id).length;
    }
    // 未加载时，尝试根据 mark 预估
    if (filterMarks.value?.length && c.scenario_marks?.length) {
      const caseMarks = new Set(c.scenario_marks);
      const matchedMarks = filterMarks.value.filter((m: string) => caseMarks.has(m));
      // 如果用例的 scenario_marks 完全不含当前 mark，返回 0
      if (!matchedMarks.length) return 0;
    }
    return scenarioTotal(c);
  }

  // 测试参数展示字段与主题色（与系统语义色一致，半透明底不突兀）
  const PLAN_FIELDS: { key: string; label: string; cls: string }[] = [
    { key: 'version', label: '版本', cls: 'pp-version' },
    { key: 'install_type', label: '类型', cls: 'pp-install' },
    { key: 'shop', label: '店铺', cls: 'pp-shop' },
    { key: 'agent', label: 'Agent', cls: 'pp-agent' },
    { key: 'download_url', label: '下载地址', cls: 'pp-download' },
    { key: 'target_machine', label: '目标机', cls: 'pp-other' },
  ];
  // 当前平台已填写的参数（转成彩色 chips 展示）
  const planChips = computed(() => {
    const cfg = plan.value[selPlatform.value];
    if (!cfg) return [];
    const out: { key: string; label: string; value: string; cls: string }[] = [];
    for (const f of PLAN_FIELDS) {
      const v = cfg[f.key];
      if (v) out.push({ key: f.key, label: f.label, value: String(v), cls: f.cls });
    }
    return out;
  });

  /** 预览 / 确认弹窗里展示的参数：远程开了参数覆盖时，版本 / 店铺 / Agent 换成覆盖值 */
  const previewChips = computed(() => {
    if (!overrideActive.value) return planChips.value;
    const overridden = new Set(['version', 'shop', 'agent']);
    const out = planChips.value.filter((c) => !overridden.has(c.key));
    for (const f of PLAN_FIELDS) {
      const v = overridden.has(f.key) ? overridePlan.value[f.key] : '';
      if (v) out.push({ key: f.key, label: f.label, value: String(v), cls: f.cls });
    }
    return out;
  });

  function firstLine(doc: any, max = 40) {
    if (!doc) return '';
    const line = doc.split('\n')[0].trim();
    return line.length > max ? line.slice(0, max) + '…' : line;
  }

  // ── 子场景加载 ──────────────────────────────────────
  async function loadScenarios(node: any) {
    if (!node.caseRef?.path) return;
    const caseId = node.id;
    if (scenariosCache.value[caseId]?.loaded) return;
    loadingScenarios.value[caseId] = true;
    try {
      const { data } = await http.get('/cases/collect', {
        params: { case: node.caseRef.path },
      });
      if (data?.success && data.scenarios) {
        scenariosCache.value[caseId] = {
          scenarios: data.scenarios,
          loaded: true,
        };
        // 触发树重建
        node.scenariosLoaded = true;
      }
    } catch (e) {
      console.error('加载子场景失败', e);
    } finally {
      loadingScenarios.value[caseId] = false;
    }
  }

  function onExpand(_expandedKeys: any[], info: any) {
    // 展开文件节点时自动加载子场景
    if (info?.expanded && info.node?.type === 'case') {
      loadScenarios(info.node);
    }
  }

  // ── 勾选变化 ────────────────────────────────────────
  function onCheck(_keys: any, info: any) {
    const nodes = info?.checkedNodes || [];
    // 收集勾选的用例文件
    checkedCases.value = nodes.filter((n: any) => n.type === 'case').map((n: any) => n.caseRef);
    // 收集勾选的子场景，按文件分组。存完整对象而不只是 param_id：
    // 不同测试类下的同名 param_id 靠 className 区分
    const scenarioMap: Record<string, any[]> = {};
    for (const n of nodes) {
      if (n.type === 'scenario' && n.casePath && n.paramId) {
        (scenarioMap[n.casePath] = scenarioMap[n.casePath] || []).push({
          paramId: n.paramId,
          className: n.className || '',
          nodeid: n.nodeid || '',
        });
      }
    }
    // 缓存到 checkedCases 上，供执行时拼 -k 参数与汇总表展示
    for (const c of checkedCases.value) {
      const picked = scenarioMap[c.path];
      c._selectedScenarios = picked?.length ? picked : undefined;
    }
  }

  function checkAllFiltered() {
    // 收集当前过滤命中的所有用例 ID
    const ids = filteredCases.value.map((c) => `case:${c.path}`);
    // 合并已有勾选（保留已勾但不在当前过滤中的用例）
    const existing = new Set(checkedKeys.value.filter((k: string) => !filteredCaseIds.value.has(k)));
    checkedKeys.value = [...existing, ...ids];
    // 刷新 checkedCases
    updateCheckedFromKeys();
  }

  function uncheckAllFiltered() {
    // 仅移除当前过滤命中的用例勾选，保留已勾但不在过滤中的
    const remaining = checkedKeys.value.filter((k: string) => !filteredCaseIds.value.has(k));
    checkedKeys.value = remaining;
    updateCheckedFromKeys();
  }

  function updateCheckedFromKeys() {
    // 从 checkedKeys 反查 caseRef（allCases 是扁平列表，按 case:<path> 直接匹配）
    const pathToCase = new Map<string, any>();
    for (const c of allCases.value) {
      pathToCase.set(`case:${c.path}`, c);
    }
    checkedCases.value = checkedKeys.value
      .filter((k: string) => k.startsWith('case:'))
      .map((k: string) => pathToCase.get(k))
      .filter(Boolean);
  }

  function clearChecked() {
    checkedKeys.value = [];
    checkedCases.value = [];
  }

  function markState(mark: string): '' | 'include' | 'exclude' {
    if (filterMarks.value.includes(mark)) return 'include';
    if (excludeMarks.value.includes(mark)) return 'exclude';
    return '';
  }

  // 包含 → 排除 → 取消
  function cycleMark(mark: string) {
    const state = markState(mark);
    if (state === 'include') {
      filterMarks.value = filterMarks.value.filter((m) => m !== mark);
      excludeMarks.value = [...excludeMarks.value, mark];
    } else if (state === 'exclude') {
      excludeMarks.value = excludeMarks.value.filter((m) => m !== mark);
    } else {
      filterMarks.value = [...filterMarks.value, mark];
    }
    onFilterChange();
  }

  function onFilterChange() {
    // 过滤条件变化时自动展开所有平台节点
    expandedKeys.value = treeData.value.map((n: any) => n.id);
    // 如果有 mark 过滤，异步加载包含该 mark 的文件列表
    if (filterMarks.value.length > 0) {
      fetchMarkedFiles();
    }
  }

  // 平台切换：只保留该平台的勾选并自动展开，避免跨平台残留选中项
  function onPlatformChange() {
    const keep = new Set(
      (allCases.value || [])
        .filter((c) => c.platform === selPlatform.value)
        .map((c) => `case:${c.path}`),
    );
    checkedKeys.value = checkedKeys.value.filter(
      (k: string) => !k.startsWith('case:') || keep.has(k),
    );
    updateCheckedFromKeys();
    expandedKeys.value = treeData.value.map((n: any) => n.id);
    if (overrideOn.value) resetOverridePlan();
  }

  function onPlatformSelect(p: string) {
    if (p === selPlatform.value) return;
    selPlatform.value = p;
    onPlatformChange();
  }

  async function fetchMarkedFiles() {
    loadingMarkedFiles.value = true;
    for (const mark of filterMarks.value) {
      if (markedFiles.value[mark]) continue; // 已缓存
      try {
        const { data } = await http.get('/cases/with-mark', { params: { mark } });
        if (data?.files) {
          markedFiles.value[mark] = data.files;
        }
      } catch (e) {
        console.error(`获取 mark ${mark} 文件列表失败`, e);
      }
    }
    loadingMarkedFiles.value = false;
  }

  // ── 数据加载 ────────────────────────────────────────
  async function reload() {
    loadingCases.value = true;
    loadingModules.value = true;
    try {
      const [casesRes, modulesRes, marksRes] = await Promise.all([
        http.get('/cases/'),
        http.get('/cases/modules'),
        http.get('/cases/marks'),
      ]);
      allCases.value = Array.isArray(casesRes.data) ? casesRes.data : [];
      modules.value = Array.isArray(modulesRes.data) ? modulesRes.data : [];
      availableMarks.value = Array.isArray(marksRes.data) ? marksRes.data : [];
    } catch (e) {
      message.error('加载用例失败');
    } finally {
      loadingCases.value = false;
      loadingModules.value = false;
    }
  }

  /** 点「执行」只做校验并开确认弹窗，真正执行在 confirmRun */
  function run() {
    if (!checkedCases.value.length) {
      message.warning('请先勾选用例');
      return;
    }
    if (runScope.value === 'remote' && !targetMachine.value) {
      message.warning('请选择执行机器');
      return;
    }
    confirmVisible.value = true;
  }

  /** 弹窗确认后真正下发 */
  async function confirmRun() {
    confirmVisible.value = false;
    if (runScope.value === 'remote') {
      running.value = true;
      try {
        await runRemote();
      } finally {
        running.value = false;
      }
      return;
    }
    running.value = true;
    try {
      const targets = checkedCases.value.map((c) => c.path);
      const payload: any = { targets };

      // 勾了子场景时拼 -k：带类名的用 "ClassName and param_id" 区分同名场景
      const picked = checkedCases.value.flatMap((c) => c._selectedScenarios || []);
      if (picked.length) {
        const exprs = picked.map((s: any) =>
          s.className ? `(${s.className} and "${s.paramId}")` : `"${s.paramId}"`,
        );
        payload.args = ['-k', exprs.join(' or ')];
      }

      // marks / mark_expr：勾了排除 mark 时拼带 and not 的表达式
      // （后端 mark_expr 优先于 marks），否则保持提交 marks 列表
      const markExpr = buildMarkExpr();
      if (markExpr) {
        payload.mark_expr = markExpr;
      } else if (filterMarks.value.length > 0) {
        payload.marks = filterMarks.value;
      }

      if (taskName.value.trim()) payload.name = taskName.value.trim();
      const { data } = await http.post('/cases/execute-batch', payload);
      const taskId: string = data.task_id;
      message.success({
        content: () =>
          h('span', [
            `已提交本机执行（任务 ${taskId.slice(0, 8)}…），请到「任务记录」查看进度 `,
            h(
              'a',
              { onClick: () => router.push(`/test/monitor?mode=local&focus=${encodeURIComponent(taskId)}`) },
              '查看任务 →',
            ),
          ]),
        duration: 5,
      });
    } catch (e: any) {
      message.error(e.response?.data?.error || '提交执行失败');
    } finally {
      running.value = false;
    }
  }

  // 远程执行：按平台分组后逐个下发到目标机器，计划参数用「测试参数」该平台的默认值
  // （开了参数覆盖时当前平台用覆盖值）
  async function runRemote() {
    const groups: Record<string, string[]> = {};
    for (const c of checkedCases.value) {
      const p = c.platform || 'other';
      (groups[p] = groups[p] || []).push(c.path);
    }
    if (checkedCases.value.some((c) => c._selectedScenarios?.length)) {
      message.info('远程执行按整个用例文件下发（子场景级过滤仅本机生效）');
    }

    // 排除 mark 生效时提交 mark_expr（后端优先于 marks 列表）
    const markExpr = buildMarkExpr();
    const submitted: string[] = [];
    for (const [p, paths] of Object.entries(groups)) {
      const cfg = overrideOn.value && p === selPlatform.value ? overridePlan.value : plan.value[p] || {};
      const taskPlan: TestPlan = { version: cfg.version || '', shop: cfg.shop || '', agent: cfg.agent || '' };
      const req: SubmitTaskRequest = {
        target_machine: targetMachine.value || '',
        platform: p,
        cases: paths,
        plan: taskPlan,
        marks: markExpr ? undefined : (filterMarks.value.length ? filterMarks.value : undefined),
        mark_expr: markExpr || undefined,
        skip_install: skipInstall.value || undefined,
        keep_alive: keepAlive.value || undefined,
        name: taskName.value.trim() || undefined,
      };
      try {
        const res = await submitTask(req);
        if (res.data.success && res.data.task_id) {
          submitted.push(res.data.task_id);
        } else {
          message.error(`平台 ${platformLabel(p)} 下发失败：${res.data.error || '未知错误'}`);
        }
      } catch (e: any) {
        message.error(`平台 ${platformLabel(p)} 下发失败：${e?.response?.data?.error || e.message}`);
      }
    }

    if (submitted.length) {
      message.success(`已下发 ${submitted.length} 个远程任务到 ${machineLabel(targetMachine.value)}`);
      // 落到「任务记录」的远程视图并打开第一个任务；多任务时其余的在同一列表里
      router.push(`/test/monitor?mode=remote&focus=${encodeURIComponent(submitted[0])}`);
    }
  }

  // ── 保存为定时任务：按跨页约定写 sessionStorage 后跳到定时任务页的新建弹窗 ──
  function saveAsSchedule() {
    const picked = checkedCases.value.filter((c) => c.platform === selPlatform.value);
    if (!picked.length) {
      message.warning('请先勾选当前平台的用例');
      return;
    }
    if (picked.length < checkedCases.value.length) {
      message.warning(`已忽略 ${checkedCases.value.length - picked.length} 个非${platformLabel(selPlatform.value)}平台的用例`);
    }
    if (picked.some((c) => c._selectedScenarios?.length)) {
      message.info('定时任务按整个用例文件执行，已选的子场景不会单独保存');
    }
    const markExpr = buildMarkExpr();
    const prefill = {
      name: taskName.value.trim() || undefined,
      platform: selPlatform.value,
      cases: picked.map((c) => c.file || c.path),
      marks: filterMarks.value.length ? [...filterMarks.value] : undefined,
      mark_expr: markExpr || undefined,
      machine: runScope.value === 'remote' ? targetMachine.value : undefined,
    };
    sessionStorage.setItem(SCHEDULE_PREFILL_KEY, JSON.stringify(prefill));
    router.push('/test/schedule?prefill=1');
  }

  // ── 预选用例重跑（?preselect=1）：按 nodeid 的文件部分精确匹配，不行再按文件名 / 函数名兜底 ──
  const normPath = (s: string) => String(s || '').replace(/\\/g, '/').replace(/^\.\//, '');

  function matchPreselect(nodeid: string, platform?: string) {
    const n = normPath(nodeid);
    const filePart = n.split('::')[0];
    const pool = platform ? allCases.value.filter((c) => c.platform === platform) : allCases.value;
    const exact = pool.find((c) => {
      const abs = normPath(c.path);
      const rel = normPath(c.file);
      return filePart === rel || filePart === `tests/${rel}` || filePart === abs || abs.endsWith(`/${filePart}`);
    });
    if (exact) return exact;
    // 兜底：文件挪过目录、或只传了函数名（:: 最后一段去掉 [参数]）时按用例名对
    const fileStem = filePart.split('/').pop()?.replace(/\.py$/, '') || '';
    const funcName = n.split('::').pop()?.replace(/\[.*$/, '') || '';
    return pool.find((c) => c.name === fileStem) || pool.find((c) => c.name === funcName);
  }

  async function applyPreselect() {
    if (!route.query.preselect) return;
    const raw = sessionStorage.getItem(PRESELECT_KEY);
    sessionStorage.removeItem(PRESELECT_KEY);
    const { preselect: _p, ...rest } = route.query;
    router.replace({ path: route.path, query: rest });
    if (!raw) return;
    let data: Partial<CasePreselect>;
    try {
      data = JSON.parse(raw);
    } catch {
      message.warning('带入的用例数据无法解析');
      return;
    }
    const ids = Array.isArray(data.cases) ? data.cases.filter(Boolean) : [];
    if (!ids.length) return;
    if (!allCases.value.length) {
      message.warning('用例列表加载失败，无法带入用例');
      return;
    }

    if (data.mode === 'local' || data.mode === 'remote') runScope.value = data.mode;
    if (data.machine && remoteMachines.value.some((m) => m.ip === data.machine)) {
      targetMachine.value = data.machine;
      runScope.value = 'remote';
    }

    const knownPlatform = PLATFORMS.some((p) => p.value === data.platform) ? data.platform : undefined;
    const matched = new Map<string, any>();
    let hitCount = 0;
    for (const id of ids) {
      const c = matchPreselect(id, knownPlatform);
      if (c) {
        hitCount += 1;
        matched.set(c.path, c);
      }
    }
    const missed = ids.length - hitCount;
    const cases = [...matched.values()];
    const platform = knownPlatform || cases[0]?.platform;
    if (platform && platform !== selPlatform.value) {
      selPlatform.value = platform;
      onPlatformChange();
    }

    const keys = cases.filter((c) => c.platform === selPlatform.value).map((c) => `case:${c.path}`);
    checkedKeys.value = [...new Set([...checkedKeys.value, ...keys])];
    updateCheckedFromKeys();
    expandedKeys.value = treeData.value.map((n: any) => n.id);

    const source = data.source ? `（${data.source}）` : '';
    if (keys.length) {
      message.success(`已带入 ${hitCount} 个用例${source}，按用例文件勾选了 ${keys.length} 个`, 5);
    }
    if (cases.length > keys.length) {
      message.warning(`${cases.length - keys.length} 个用例文件不属于${platformLabel(selPlatform.value)}，未勾选`, 5);
    }
    if (missed) message.warning(`${missed} 个用例在当前用例列表里没找到，未带入`, 5);
  }

  // 加载执行机器（远程作用域用），支持 URL ?machine=<ip> 预选（机器管理「执行任务」跳转）
  async function loadMachines() {
    try {
      const res = await getMachinesList();
      machines.value = res.data.data || [];
    } catch (e: any) {
      machines.value = [];
    }
    const q = route.query.machine as string | undefined;
    if (q && machines.value.some((m) => m.ip === q && m.is_local)) {
      // 指定的是控制台所在机器：走「本机」执行位置
      runScope.value = 'local';
    } else if (q && machines.value.some((m) => m.ip === q && !m.is_local)) {
      targetMachine.value = q;
      runScope.value = 'remote';
    } else if (!targetMachine.value && runScope.value === 'remote') {
      // 自动选择空闲且在线的机器
      const idle = remoteMachines.value.find((m) => m.status === 'online' && !m.current_task);
      if (idle) {
        targetMachine.value = idle.ip;
      } else {
        // 没有空闲机器则选第一台在线的
        const online = remoteMachines.value.find((m) => m.status === 'online');
        if (online) {
          targetMachine.value = online.ip;
        }
      }
    }
  }

  async function loadPlan() {
    try {
      const { data } = await http.get('/plan/');
      plan.value = data.plan || {};
    } catch (e) {
      plan.value = {};
    }
  }

  onMounted(async () => {
    loadPlan();
    if (typeof ResizeObserver !== 'undefined' && markBox.value) {
      markObserver = new ResizeObserver(() => measureMarks());
      markObserver.observe(markBox.value);
    }
    // 预选用例要等用例列表和机器列表都到了再套用
    await Promise.all([reload(), loadMachines()]);
    await applyPreselect();
  });

  onBeforeUnmount(() => markObserver?.disconnect());
</script>

<style scoped>
.page {
  min-height: 100%;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.run-bar {
  position: sticky;
  bottom: 0;
  z-index: 5;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  background: var(--bg-card);
  box-shadow: 0 -4px 16px rgba(var(--fg-rgb), 0.06);
}
.run-bar__summary {
  flex: 1;
  min-width: 0;
  color: var(--text-secondary);
}
.run-bar__summary strong {
  color: var(--text-primary);
  font-size: var(--vben-font-size-lg);
  font-variant-numeric: tabular-nums;
}
.filter-card {
  flex-shrink: 0;
}
.filter-bar {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.filter-group {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  flex-wrap: wrap;
}
.filter-label {
  color: var(--text-secondary);
  font-size: var(--vben-font-size-base);
  font-weight: 600;
  min-width: 48px;
  line-height: 26px;
  white-space: nowrap;
}
.label-tip {
  margin-left: 2px;
  color: var(--text-muted);
  font-size: 12px;
  cursor: help;
}
.mark-area {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  min-width: 0;
}
.mark-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 8px;
  width: 100%;
  min-width: 0;
}
/* 两行：chip 高 26px + 行距 6px */
.mark-chips.collapsed {
  max-height: 58px;
  overflow: hidden;
}
.mark-more {
  font-size: var(--vben-font-size-sm);
}
.mark-summary {
  color: var(--text-secondary);
  font-size: var(--vben-font-size-sm);
}
.mark-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 10px;
  border: 1px solid var(--border-color);
  border-radius: 999px;
  background: var(--bg-card);
  color: var(--text-secondary);
  font-size: var(--vben-font-size-sm);
  line-height: 20px;
  cursor: pointer;
  transition:
    color 150ms ease-out,
    border-color 150ms ease-out,
    background-color 150ms ease-out;
}
.mark-chip:hover {
  border-color: var(--border-input);
  color: var(--text-primary);
}
.mark-chip.include {
  border-color: var(--accent);
  background: var(--accent-bg);
  color: var(--accent);
  font-weight: 600;
}
.mark-chip.exclude {
  border-color: rgba(var(--fg-rgb), 0.3);
  background: rgba(var(--fg-rgb), 0.05);
  color: var(--text-muted);
  text-decoration: line-through;
}
.filter-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  padding-top: 8px;
  border-top: 1px dashed var(--border-color);
}
.hit-count {
  color: var(--text-secondary);
  font-size: var(--vben-font-size-base);
}
.hit-count strong {
  color: var(--accent);
  font-size: var(--vben-font-size-lg);
  font-variant-numeric: tabular-nums;
}
.radio-and.ant-radio-button-wrapper-checked {
  border-color: var(--accent);
  color: var(--accent);
}
.radio-or.ant-radio-button-wrapper-checked {
  border-color: var(--warning-color);
  color: var(--hue-orange-text);
}
.grow {
  display: flex;
  flex-direction: column;
}
.grow :deep(.ant-card-body) {
  display: flex;
  flex-direction: column;
  max-height: 50vh;
  overflow: auto;
}
.grow-fill {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 200px;
  background: var(--bg-card);
}
.grow-fill :deep(.ant-card-body) {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: var(--bg-card);
}
.grow-fill :deep(.ant-table-wrapper) {
  flex: 1;
}
.theme-table {
  background: var(--bg-card);
}
.theme-table :deep(.ant-table) {
  background: var(--bg-card);
}
.theme-table :deep(.ant-table-tbody > tr > td) {
  background: var(--bg-card);
}
.theme-table :deep(.ant-table-thead > tr > th) {
  background: var(--bg-card-alt);
}
.theme-table :deep(.ant-table-expanded-row > td) {
  background: var(--bg-card-alt);
}
.case-name {
  color: var(--text-primary);
  font-weight: 500;
}
.case-doc-line {
  overflow: hidden;
  color: var(--text-muted);
  font-size: var(--vben-font-size-sm);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.doc-expand {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 2px 4px;
}
.doc-expand__title {
  color: var(--text-secondary);
  font-size: var(--vben-font-size-sm);
  font-weight: 600;
}
.toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.label {
  color: var(--text-primary);
  font-size: 16px;
  font-weight: 700;
}
.hint {
  color: var(--text-muted);
  font-size: var(--vben-font-size-base);
}
.plan-preview {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px dashed var(--border-color);
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.plan-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  font-size: var(--vben-font-size-sm);
}
.plan-label {
  color: var(--text-secondary);
  font-weight: 600;
}
.plan-params {
  color: var(--text-muted);
}
.plan-edit {
  margin-left: 4px;
  white-space: nowrap;
}
.m-0 {
  margin: 0;
}
.ml-1 {
  margin-left: 4px;
}
.hint-sm {
  color: var(--text-muted);
  font-size: var(--vben-font-size-sm);
}
/* 远程高级选项：ghost 折叠区，表头贴着参数预览 */
.adv-collapse {
  margin-top: 8px;
}
.adv-collapse :deep(.ant-collapse-header) {
  padding: 4px 0 !important;
  align-items: center !important;
}
.adv-collapse :deep(.ant-collapse-content-box) {
  padding: 4px 0 0 22px !important;
}
.adv-title {
  color: var(--text-secondary);
  font-size: var(--vben-font-size-sm);
  font-weight: 600;
}
.adv-title .anticon {
  margin-right: 4px;
}
.adv-summary {
  margin-left: 6px;
  color: var(--hue-orange-text);
  font-size: var(--vben-font-size-sm);
}
.adv-body {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 20px;
}
.override-form {
  margin-top: 10px;
  padding: 10px 12px;
  border: 1px dashed var(--border-color);
  border-radius: 6px;
  row-gap: 8px;
}
.override-form :deep(.plan-params-form) {
  display: flex;
  flex-wrap: wrap;
  row-gap: 8px;
}
.override-form :deep(.ant-form-item-control-input-content) {
  width: 220px;
}
/* 测试参数彩色 chips：字段色与系统语义色一致，浅半透明底不突兀 */
.plan-chip {
  display: inline-flex;
  align-items: center;
  padding: 1px 10px;
  border-radius: 4px;
  font-size: var(--vben-font-size-sm);
  line-height: 22px;
}
.pp-version {
  color: var(--hue-blue-text);
  background: rgba(var(--hue-blue-rgb), 0.12);
}
.pp-install {
  color: var(--hue-orange-text);
  background: rgba(var(--hue-orange-rgb), 0.12);
}
.pp-shop {
  color: var(--hue-green-text);
  background: rgba(var(--hue-green-rgb), 0.12);
}
.pp-agent {
  color: var(--accent);
  background: rgba(var(--accent-rgb), 0.12);
}
.pp-download {
  color: var(--hue-violet-text);
  background: rgba(var(--hue-violet-rgb), 0.12);
}
.pp-other {
  color: var(--text-secondary);
  background: rgba(var(--hue-slate-rgb), 0.12);
}
.hdr {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.muted {
  color: var(--text-muted);
}
.pad {
  padding: 12px;
}
.case-tree {
  background: transparent;
}
.tree-node {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 1;
  overflow: hidden;
  flex-wrap: wrap;
}
.tree-node.platform .node-label {
  font-weight: 600;
  color: var(--accent);
}
.tree-node.case .node-label {
  color: var(--text-secondary);
}
.node-doc {
  color: var(--text-muted);
  font-size: var(--vben-font-size-sm);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  margin-left: 4px;
}
.doc {
  white-space: pre-wrap;
  font-size: var(--vben-font-size-sm);
  line-height: 1.5;
  color: var(--text-secondary);
}
.mark-tag {
  font-size: var(--vben-font-size-sm);
  line-height: 16px;
  padding: 0 4px;
  margin: 0 2px;
}

/* 二次确认弹窗 */
.confirm-grid {
  display: flex;
  flex-direction: column;
  gap: 10px;
  font-size: 14px;
}
.confirm-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}
.confirm-row.warn {
  background: rgba(var(--hue-orange-rgb), 0.08);
  padding: 6px;
  border-radius: 4px;
}
.confirm-label {
  min-width: 80px;
  color: var(--text-primary);
  font-weight: 700;
  flex-shrink: 0;
}
.confirm-value {
  flex: 1;
  color: var(--text-primary);
}
.confirm-value.strong {
  font-weight: 600;
  font-size: 16px;
  color: var(--accent);
}
.confirm-value.hint {
  color: var(--text-muted);
  font-size: 13px;
}
.plan-chip-mini {
  display: inline-block;
  padding: 2px 8px;
  margin-right: 6px;
  border-radius: 3px;
  font-size: 12px;
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent);
}

/* 已选子场景展示 */
.scenario-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.scenario-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 12px;
  background: rgba(var(--hue-green-rgb), 0.1);
  color: var(--hue-green-text);
  border: 1px solid rgba(var(--hue-green-rgb), 0.2);
}
.node-class {
  font-size: 11px;
  color: var(--text-muted);
  opacity: 0.6;
  margin-left: 4px;
}
</style>
