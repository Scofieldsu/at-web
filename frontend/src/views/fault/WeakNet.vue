<template>
  <div class="weaknet-container">
    <!-- 状态条 -->
    <div class="status-bar">
      <span class="stat">
        <span class="dot" :class="bar.dot" /><span class="strong">{{ bar.text }}</span>
      </span>
      <template v-if="isRunning && !statusError">
        <span class="stat">
          <a-tag color="orange" class="m-0">{{
            currentConfig ? currentConfig.preset_name || '自定义配置' : '外部实例'
          }}</a-tag>
        </span>
        <span v-if="statusData.summary" class="stat"><code class="summary">{{ statusData.summary }}</code></span>
        <span class="stat muted">PID {{ statusData.pid ?? '-' }}</span>
        <span v-if="statusData.elapsed_seconds" class="stat muted"
          >已运行 {{ formatDuration(statusData.elapsed_seconds) }}</span
        >
      </template>
      <span class="stat"><span class="dot" :class="install.dot" />{{ install.text }}</span>
      <span v-if="statusError" class="stat err small ellipsis" :title="statusError">{{ statusError }}</span>
      <span class="grow" />
      <span class="stat muted small">{{ statusError ? '上次成功' : '刷新于' }} {{ lastText }}</span>
      <a-button size="small" :loading="refreshing" @click="refreshAll"><ReloadOutlined />刷新</a-button>
      <a-button v-if="isRunning" size="small" danger :loading="stopping" @click="handleStop">
        <PoweroffOutlined />停止弱网
      </a-button>
    </div>

    <a-alert v-if="installed === false" type="error" show-icon>
      <template #message>弱网工具未安装，启动已禁用</template>
      <template #description>
        {{ installStatus?.message || `找不到 ${statusData.exe_path || 'weaknet.exe'}` }}
        <a-button size="small" class="ml" @click="showInstallGuide">查看安装指南</a-button>
        <a-button size="small" class="ml" @click="refreshAll">重新检查</a-button>
      </template>
    </a-alert>

    <a-alert v-if="isRunning && !currentConfig && !statusError" type="warning" show-icon>
      <template #message>外部启动</template>
      <template #description>
        检测到系统中运行的弱网实例（PID={{ statusData.pid }}），但该实例不是通过本管理控制台启动，无法查看配置详情。
        可点击「停止弱网」结束该进程。
      </template>
    </a-alert>

    <!-- 快捷预设卡片 -->
    <a-card class="theme-card">
      <template #title>
        <span class="sec-title tint-blue"><ThunderboltOutlined />快捷预设</span>
      </template>
      <template #extra>
        <div class="card-extra">
          <span class="extra-hint">点卡片启动；「设置」可改参数，修改保存在本浏览器</span>
          <a-button size="small" @click="openCollect()"><AimOutlined />采集 IP 段</a-button>
          <HelpPopover title="重要提示">
            <div class="tips-item">弱网工具需<strong>管理员权限</strong>运行</div>
            <div class="tips-item">仅影响匹配过滤规则的流量</div>
            <div class="tips-item">测试完成后<strong>务必停止</strong>弱网</div>
            <div class="tips-item">启动失败查杀软是否拦截 WinDivert</div>
            <div class="tips-item">运行中点另一张卡片会先停止当前弱网再切换</div>
            <div class="tips-item">演示环境不实际影响流量</div>
            <div class="tips-item">安装检查、预设说明、过滤规则语法见页底「安装检查与说明」</div>
          </HelpPopover>
        </div>
      </template>

      <div class="preset-grid">
        <a-card
          v-for="preset in displayPresets"
          :key="preset.key"
          size="small"
          :class="[
            'preset-card',
            {
              recommended: isRecommended(preset.key),
              customized: !!overrides[preset.key],
              running: runningPresetKey === preset.key,
              disabled: installed === false,
            },
          ]"
          :hoverable="installed !== false"
          @click="handlePresetSelect(preset.key)"
        >
          <template #title>
            <span class="card-title" :title="preset.name">{{ preset.name }}</span>
          </template>
          <template #extra>
            <a-button type="link" size="small" @click.stop="openPresetEditor(preset.key)">
              <EditOutlined />设置
            </a-button>
          </template>

          <div class="card-content">
            <div
              v-if="runningPresetKey === preset.key || startingKey === preset.key || isRecommended(preset.key) || overrides[preset.key]"
              class="card-tags"
            >
              <a-tag v-if="runningPresetKey === preset.key" color="orange">运行中</a-tag>
              <a-tag v-else-if="startingKey === preset.key" color="processing">启动中</a-tag>
              <a-tag v-if="isRecommended(preset.key)" color="success">推荐</a-tag>
              <a-tag v-if="overrides[preset.key]" color="orange">已改</a-tag>
            </div>
            <p class="description">{{ preset.description }}</p>
            <div class="params">
              <div v-for="line in describeConfig(effectiveConfig(preset.key))" :key="line" class="param-item">
                <DashboardOutlined />
                <span>{{ line }}</span>
              </div>
              <div v-if="overrides[preset.key] && overrides[preset.key].filter_rule !== preset.config.filter_rule" class="param-item">
                <FilterOutlined />
                <span>过滤规则已改</span>
              </div>
            </div>
          </div>
        </a-card>
      </div>
    </a-card>

    <!-- 自定义配置表单 -->
    <a-card class="theme-card">
      <template #title>
        <span class="sec-title tint-green"><SettingOutlined />自定义配置</span>
      </template>

      <a-form :model="customConfig" layout="vertical" class="custom-form">
        <ClumsyParamsForm v-model="customConfig" />
        <a-form-item style="margin-top: 12px">
          <a-button type="primary" :loading="starting" :disabled="installed === false" @click="handleCustomStart">
            <PlayCircleOutlined />启动自定义弱网
          </a-button>
          <span v-if="isRunning" class="muted small ml">当前有弱网在运行，启动前会确认停止并切换</span>
        </a-form-item>
      </a-form>
    </a-card>

    <!-- 安装检查与说明 -->
    <a-card class="theme-card">
      <template #title>
        <span class="sec-title tint-purple"><QuestionCircleOutlined />安装检查与说明</span>
      </template>
      <a-collapse v-model:activeKey="activeKeys" ghost>
        <a-collapse-panel header="安装状态检查" key="4">
          <div v-if="installStatus">
            <a-descriptions :column="1" bordered size="small">
              <a-descriptions-item label="安装状态">
                <a-tag :color="installStatus.installed ? 'success' : 'error'">
                  {{ installStatus.installed ? '已安装' : '未安装' }}
                </a-tag>
              </a-descriptions-item>
              <a-descriptions-item label="可执行文件">
                <code>{{ installStatus.path }}</code>
              </a-descriptions-item>
              <a-descriptions-item label="版本">{{ installStatus.version || '-' }}</a-descriptions-item>
              <a-descriptions-item label="消息">{{ installStatus.message }}</a-descriptions-item>
            </a-descriptions>
            <a-button
              v-if="!installStatus.installed"
              type="link"
              style="margin-top: 8px"
              @click="showInstallGuide"
            >
              查看安装指南
            </a-button>
          </div>
          <a-button type="primary" size="small" style="margin-top: 8px" @click="checkInstallation">刷新状态</a-button>
        </a-collapse-panel>

        <a-collapse-panel header="预设配置说明" key="2">
          <a-descriptions :column="1" bordered size="small">
            <a-descriptions-item label="基线">无弱网注入，用于对比测试基线性能</a-descriptions-item>
            <a-descriptions-item label="3G 网络">
              延迟 200ms，丢包 5% - 模拟 3G 网络环境，适合轻度弱网测试
            </a-descriptions-item>
            <a-descriptions-item label="2G 网络">
              <strong>延迟 500ms，丢包 10% - 推荐用于日常弱网测试</strong>
            </a-descriptions-item>
            <a-descriptions-item label="极差网络">
              延迟 1000ms，丢包 20% - 极端弱网场景，测试系统降级能力
            </a-descriptions-item>
            <a-descriptions-item label="断网模拟">
              100% 丢包 - 模拟完全断网，测试断网后的恢复逻辑
            </a-descriptions-item>
            <a-descriptions-item label="平台预设">
              仅影响对应平台的虚拟网段流量（演示数据），可配合「采集 IP 段」更新
            </a-descriptions-item>
          </a-descriptions>
        </a-collapse-panel>

        <a-collapse-panel header="过滤规则语法" key="3">
          <p>使用 WinDivert 过滤语法，常用规则示例：</p>
          <pre class="syntax"><code># 只影响 Mock 服务流量（推荐，演示端口 8765）
tcp.DstPort == 8765 or tcp.SrcPort == 8765

# 只影响出站流量
outbound and tcp.DstPort == 8765

# 只影响某个网段
(ip.DstAddr >= 10.0.1.0 and ip.DstAddr <= 10.0.1.255)</code></pre>
        </a-collapse-panel>
      </a-collapse>
    </a-card>

    <!-- 预设卡片参数编辑 -->
    <a-modal
      v-model:open="editorOpen"
      :title="`设置参数：${editingPreset?.name || ''}`"
      width="980px"
      :mask-closable="false"
    >
      <a-form v-if="editingConfig" layout="vertical">
        <ClumsyParamsForm v-model="editingConfig" />
      </a-form>
      <template #footer>
        <a-button style="float: left" @click="resetPresetEditor">恢复预设默认</a-button>
        <a-button v-if="editingPlatform" style="float: left" @click="openCollect(editingPlatform.key)">
          <AimOutlined />采集{{ editingPlatform.label }} IP 段
        </a-button>
        <a-button @click="editorOpen = false">取消</a-button>
        <a-button @click="savePresetEditor(false)">保存</a-button>
        <a-button type="primary" :loading="starting" :disabled="installed === false" @click="savePresetEditor(true)"
          >保存并启动</a-button
        >
      </template>
    </a-modal>

    <!-- 按平台采集 IP 段 -->
    <a-modal v-model:open="collectOpen" title="采集平台 IP 段" width="900px" :mask-closable="!collecting">
      <a-form layout="inline" style="row-gap: 8px">
        <a-form-item label="平台">
          <a-select v-model:value="collectForm.platform" style="width: 130px" :disabled="collecting">
            <a-select-option v-for="p in collectPlatforms" :key="p.key" :value="p.key">{{ p.label }}</a-select-option>
          </a-select>
        </a-form-item>
        <a-form-item label="采样时长">
          <a-input-number v-model:value="collectForm.seconds" :min="5" :max="60" addon-after="秒" style="width: 120px" :disabled="collecting" />
        </a-form-item>
        <a-form-item label="归并网段">
          <a-select v-model:value="collectForm.prefix_len" style="width: 100px" :disabled="collecting">
            <a-select-option :value="16">/16</a-select-option>
            <a-select-option :value="24">/24</a-select-option>
            <a-select-option :value="32">单 IP</a-select-option>
          </a-select>
        </a-form-item>
        <a-form-item>
          <a-button type="primary" :loading="collecting" @click="runCollect">
            {{ collecting ? `采样中 ${collectRemain}s` : '开始采集' }}
          </a-button>
        </a-form-item>
      </a-form>
      <a-alert
        v-if="currentCollectPlatform"
        type="info"
        show-icon
        style="margin: 12px 0"
        :message="currentCollectPlatform.hint + '（演示：IP 为模拟数据）'"
      />

      <template v-if="collectResult">
        <a-alert v-for="w in collectResult.warnings" :key="w" type="warning" show-icon style="margin-bottom: 8px" :message="w" />
        <a-table :data-source="collectResult.networks" :columns="collectColumns" row-key="cidr" size="small" :pagination="false" :scroll="{ y: 260 }">
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'covered'">
              <a-tag :color="record.covered ? 'default' : 'orange'">{{ record.covered ? '已覆盖' : '新网段' }}</a-tag>
            </template>
            <template v-else-if="column.key === 'ips'">{{ record.ips.join(', ') }}</template>
          </template>
        </a-table>
        <div class="collect-meta">
          共 {{ collectResult.ip_count }} 个 IP / {{ collectResult.networks.length }} 个网段；
          采到的进程：{{ Object.entries(collectResult.processes).map(([n, c]) => `${n}×${c}`).join('、') }}；
          已排除中控：{{ collectResult.excluded.join('、') || '无' }}
        </div>
        <a-textarea :value="collectResult.filter_rule" :auto-size="{ minRows: 2, maxRows: 5 }" readonly />
      </template>

      <template #footer>
        <a-button @click="collectOpen = false">关闭</a-button>
        <a-button :disabled="!collectResult" @click="applyCollect('custom')">填入自定义配置</a-button>
        <a-button type="primary" :disabled="!collectResult || !collectTargetPreset" @click="applyCollect('preset')">
          应用到「{{ collectTargetPresetName }}」卡片
        </a-button>
      </template>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { message, Modal } from 'ant-design-vue';
import {
  ThunderboltOutlined,
  SettingOutlined,
  QuestionCircleOutlined,
  DashboardOutlined,
  PlayCircleOutlined,
  EditOutlined,
  FilterOutlined,
  AimOutlined,
  ReloadOutlined,
  PoweroffOutlined,
} from '@ant-design/icons-vue';
import {
  startWeaknet,
  stopWeaknet,
  getStatus,
  getPresets,
  getCollectPlatforms,
  collectIps,
  defaultClumsyConfig,
  checkInstallation as apiCheckInstallation,
  type ClumsyConfig,
  type CollectPlatform,
  type CollectResult,
} from '@/api/fault/clumsy';
import { useFaultStatusStore } from '@/store/modules/faultStatus';
import HelpPopover from '@/views/platform/components/HelpPopover.vue';
import { fmtTime } from '@/views/platform/settings/common';
import ClumsyParamsForm from './ClumsyParamsForm.vue';

const fault = useFaultStatusStore();

const isRunning = ref(false);
const statusData = ref<any>({});
const currentConfig = ref<any>(null);
const statusError = ref('');
const lastAt = ref(0);
const refreshing = ref(false);
const presets = ref<any[]>([]);
const starting = ref(false);
const startingKey = ref('');
const stopping = ref(false);
const installStatus = ref<any>(null);
const activeKeys = ref<string[]>([]);

const customConfig = ref<ClumsyConfig>({
  ...defaultClumsyConfig(),
  lag_time: 500,
  drop_chance: 0.1,
  throttle_timeframe: 200,
  throttle_chance: 0.9,
});

// 预设卡片的参数修改：按 preset key 存整份配置，持久化到 localStorage，刷新页面不丢
const OVERRIDES_KEY = 'at-web-weaknet-preset-overrides';
const overrides = ref<Record<string, ClumsyConfig>>(loadOverrides());

function loadOverrides(): Record<string, ClumsyConfig> {
  try {
    return JSON.parse(localStorage.getItem(OVERRIDES_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveOverrides() {
  localStorage.setItem(OVERRIDES_KEY, JSON.stringify(overrides.value));
}

function presetByKey(key: string) {
  return presets.value.find((p) => p.key === key);
}

/** 卡片当前生效的配置：用户改过的覆盖优先，补齐新增字段的默认值 */
function effectiveConfig(key: string): ClumsyConfig {
  const base = presetByKey(key)?.config || {};
  return { ...defaultClumsyConfig(), ...base, ...(overrides.value[key] || {}) };
}

let statusTimer: number | null = null;

// 推荐的预设
const recommendedPresets = ['2g', '3g'];

// 优先显示的预设（排序）
const displayPresets = computed(() => {
  const order = [
    'baseline', '3g', '2g', 'extreme', 'disconnect',
    'platform_a_2g', 'platform_b_2g', 'platform_c_2g', 'platform_d_2g', 'chaos',
  ];
  return [...presets.value].sort((a, b) => {
    const aIndex = order.indexOf(a.key);
    const bIndex = order.indexOf(b.key);
    return (aIndex === -1 ? 999 : aIndex) - (bIndex === -1 ? 999 : bIndex);
  });
});

function isRecommended(key: string) {
  return recommendedPresets.includes(key);
}

/** status.installed 每次轮询都会带上，比一次性的安装检查新；两者都拿不到时为 null，不禁用启动 */
const installed = computed<boolean | null>(() => {
  if (typeof statusData.value?.installed === 'boolean') return statusData.value.installed;
  if (installStatus.value) return !!installStatus.value.installed;
  return null;
});

const install = computed(() => {
  if (installed.value === true) return { dot: 'ok', text: '弱网工具已安装' };
  if (installed.value === false) return { dot: 'bad', text: '弱网工具未安装' };
  return { dot: '', text: '安装状态未知' };
});

const bar = computed(() => {
  if (statusError.value) return { dot: 'bad', text: '状态获取失败' };
  if (!lastAt.value) return { dot: '', text: '加载中…' };
  if (!isRunning.value) return { dot: '', text: '未启动' };
  return { dot: 'warn', text: currentConfig.value ? '弱网运行中' : '弱网运行中（外部实例）' };
});

/** 预设启动时 preset_name 是预设名，改过参数的卡片带「（已改）」后缀 */
const runningPresetKey = computed(() => {
  const name = isRunning.value ? currentConfig.value?.preset_name : '';
  if (!name) return '';
  return presets.value.find((p) => name === p.name || name === `${p.name}（已改）`)?.key || '';
});

const lastText = computed(() => (lastAt.value ? fmtTime(lastAt.value).slice(11) : '-'));

const pct = (v: number) => `${Math.round((v || 0) * 10000) / 100}%`;

/** 卡片上逐行展示的参数；口径与后端 summary 一致（值为 0 或两个方向都关视为不生效） */
function describeConfig(c: ClumsyConfig): string[] {
  const rows: [string, boolean, string][] = [
    ['lag', c.lag_enabled && c.lag_time > 0, `延迟 ${c.lag_time}ms`],
    ['drop', c.drop_enabled && c.drop_chance > 0, `丢包 ${pct(c.drop_chance)}`],
    ['throttle', c.throttle_enabled && c.throttle_chance > 0, `节流 ${c.throttle_timeframe}ms / ${pct(c.throttle_chance)}`],
    ['bandwidth', c.bandwidth_enabled && c.bandwidth_limit > 0, `限速 ${c.bandwidth_limit}KB/s`],
    ['dup', c.dup_enabled && c.dup_chance > 0, `重复 ${pct(c.dup_chance)} ×${c.dup_count}`],
    ['out_of_order', c.out_of_order_enabled && c.out_of_order_chance > 0, `乱序 ${pct(c.out_of_order_chance)}`],
    ['tamper', c.tamper_enabled && c.tamper_chance > 0, `篡改 ${pct(c.tamper_chance)}`],
    ['reset', c.reset_enabled && c.reset_chance > 0, `TCP RST ${pct(c.reset_chance)}`],
  ];
  const lines: string[] = [];
  for (const [key, on, text] of rows) {
    const inbound = (c as any)[`${key}_inbound`] ?? true;
    const outbound = (c as any)[`${key}_outbound`] ?? true;
    if (!on || (!inbound && !outbound)) continue;
    lines.push(inbound === outbound ? text : `${text}（${inbound ? '下行' : '上行'}）`);
  }
  return lines.length ? lines : ['无弱网注入'];
}

function formatDuration(seconds: number): string {
  if (!seconds) return '-';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function errText(error: any, fallback: string) {
  return error?.response?.data?.message || error?.message || fallback;
}

// 查询状态
async function fetchStatus() {
  try {
    const res = await getStatus();
    isRunning.value = res.running;
    statusData.value = res;
    currentConfig.value = res.config;
    statusError.value = '';
    lastAt.value = Date.now();
  } catch (error) {
    console.error('获取状态失败:', error);
    statusError.value = errText(error, '获取状态失败');
  }
}

async function refreshAll() {
  refreshing.value = true;
  try {
    await Promise.all([fetchStatus(), checkInstallation()]);
  } finally {
    refreshing.value = false;
  }
}

// 加载预设配置
async function loadPresets() {
  try {
    const res = await getPresets();
    presets.value = Object.entries(res).map(([key, value]: [string, any]) => ({
      key,
      ...value,
    }));
  } catch (error) {
    message.error('加载预设配置失败');
  }
}

function runningLabel() {
  if (!currentConfig.value) return `外部实例（PID=${statusData.value.pid ?? '-'}）`;
  return currentConfig.value.preset_name || '自定义配置';
}

function confirmSwitch(next: string, same: boolean) {
  return new Promise<boolean>((resolve) => {
    Modal.confirm({
      title: same ? '停止并重新启动？' : '停止并切换？',
      content: same
        ? `「${next}」正在运行，将先停止再按卡片当前参数重新启动。`
        : `当前弱网「${runningLabel()}」正在运行。切换到「${next}」会先停止当前弱网，再按新配置启动。`,
      okText: same ? '停止并重启' : '停止并切换',
      cancelText: '取消',
      onOk: () => resolve(true),
      onCancel: () => resolve(false),
    });
  });
}

/** 运行中先确认「停止并切换」，停止成功后再启动；未安装时不发请求 */
async function launch(key: string, label: string, body: Parameters<typeof startWeaknet>[0]) {
  if (starting.value || stopping.value) return;
  if (installed.value === false) {
    message.warning('弱网工具未安装，无法启动弱网');
    return;
  }
  if (isRunning.value) {
    if (!(await confirmSwitch(label, key !== 'custom' && key === runningPresetKey.value))) return;
    if (!(await handleStop())) return;
  }

  starting.value = true;
  startingKey.value = key;
  try {
    const res = await startWeaknet(body);
    if (res.success) {
      message.success(res.message);
      fault.refresh(['weaknet']);
      await fetchStatus();
    } else {
      message.error(res.message);
    }
  } catch (error: any) {
    message.error({ content: `启动失败: ${errText(error, '启动失败')}`, duration: 8 });
  } finally {
    starting.value = false;
    startingKey.value = '';
  }
}

// 启动预设配置
async function handlePresetSelect(presetKey: string) {
  const name = presetByKey(presetKey)?.name || presetKey;
  // 改过参数的卡片按整份配置启动，preset_name 带「（已改）」便于状态栏区分
  const override = overrides.value[presetKey];
  await launch(
    presetKey,
    name,
    override
      ? { config: { ...effectiveConfig(presetKey), preset_name: `${name}（已改）` } }
      : { preset: presetKey },
  );
}

// 启动自定义配置
async function handleCustomStart() {
  await launch('custom', '自定义配置', { config: customConfig.value });
}

// ── 预设卡片参数编辑 ──
const editorOpen = ref(false);
const editingKey = ref('');
const editingConfig = ref<ClumsyConfig | null>(null);
const editingPreset = computed(() => presetByKey(editingKey.value));
const editingPlatform = computed(() => collectPlatforms.value.find((p) => p.preset === editingKey.value));

function openPresetEditor(key: string) {
  editingKey.value = key;
  editingConfig.value = JSON.parse(JSON.stringify(effectiveConfig(key)));
  editorOpen.value = true;
}

function resetPresetEditor() {
  editingConfig.value = { ...defaultClumsyConfig(), ...JSON.parse(JSON.stringify(editingPreset.value?.config || {})) };
}

async function savePresetEditor(andStart: boolean) {
  if (!editingConfig.value) return;
  const base = { ...defaultClumsyConfig(), ...(editingPreset.value?.config || {}) };
  // 和预设默认完全一致就不算修改，卡片回到原样
  if (JSON.stringify({ ...editingConfig.value, preset_name: null }) === JSON.stringify({ ...base, preset_name: null })) {
    delete overrides.value[editingKey.value];
  } else {
    overrides.value[editingKey.value] = { ...editingConfig.value };
  }
  saveOverrides();
  editorOpen.value = false;
  if (andStart) await handlePresetSelect(editingKey.value);
}

// ── 按平台采集 IP 段 ──
const collectPlatforms = ref<CollectPlatform[]>([]);
const collectOpen = ref(false);
const collecting = ref(false);
const collectRemain = ref(0);
const collectResult = ref<CollectResult | null>(null);
const collectForm = ref({ platform: 'client_a', seconds: 20, prefix_len: 16 });
const currentCollectPlatform = computed(() => collectPlatforms.value.find((p) => p.key === collectForm.value.platform));
const collectTargetPreset = computed(() => currentCollectPlatform.value?.preset || '');
const collectTargetPresetName = computed(() => presetByKey(collectTargetPreset.value)?.name || collectTargetPreset.value);
const collectColumns = [
  { title: '网段', dataIndex: 'cidr', key: 'cidr', width: 150 },
  { title: '采到的 IP', dataIndex: 'ips', key: 'ips', ellipsis: true },
  { title: '连接次数', dataIndex: 'hits', key: 'hits', width: 90 },
  { title: '原预设', key: 'covered', width: 90 },
];

async function loadCollectPlatforms() {
  try {
    collectPlatforms.value = await getCollectPlatforms();
  } catch {
    collectPlatforms.value = [];
  }
}

function openCollect(platform?: string) {
  if (platform) collectForm.value.platform = platform;
  if (collectResult.value?.platform !== collectForm.value.platform) collectResult.value = null;
  collectOpen.value = true;
}

async function runCollect() {
  collecting.value = true;
  collectResult.value = null;
  collectRemain.value = collectForm.value.seconds;
  const timer = window.setInterval(() => {
    collectRemain.value = Math.max(0, collectRemain.value - 1);
  }, 1000);
  try {
    const res = await collectIps(collectForm.value);
    if (res.success && res.data) {
      collectResult.value = res.data;
      const fresh = res.data.networks.filter((n) => !n.covered).length;
      message.success(`采到 ${res.data.networks.length} 个网段，其中 ${fresh} 个不在原预设规则里`);
    } else {
      message.error(res.message || '采集失败');
    }
  } catch (error: any) {
    message.error({ content: error.response?.data?.message || error.message || '采集失败', duration: 8 });
  } finally {
    window.clearInterval(timer);
    collecting.value = false;
  }
}

function applyCollect(target: 'custom' | 'preset') {
  const rule = collectResult.value?.filter_rule;
  if (!rule) return;
  if (target === 'custom') {
    customConfig.value.filter_rule = rule;
    message.success('已填入自定义配置的过滤规则');
  } else {
    const key = collectTargetPreset.value;
    if (editorOpen.value && editingKey.value === key && editingConfig.value) {
      // 卡片设置窗口还开着：只改窗口里的规则，由用户决定是否保存
      editingConfig.value.filter_rule = rule;
    } else {
      overrides.value[key] = { ...effectiveConfig(key), filter_rule: rule };
      saveOverrides();
    }
    message.success(`已应用到「${collectTargetPresetName.value}」卡片`);
  }
  collectOpen.value = false;
}

// 停止弱网
async function handleStop(): Promise<boolean> {
  stopping.value = true;
  try {
    const res = await stopWeaknet();
    if (res.success) {
      message.success(res.message);
      fault.refresh(['weaknet']);
      await fetchStatus();
      return true;
    }
    message.error(res.message);
    return false;
  } catch (error: any) {
    message.error({ content: `停止失败: ${errText(error, '停止失败')}`, duration: 8 });
    return false;
  } finally {
    stopping.value = false;
  }
}

// 检查安装状态
async function checkInstallation() {
  try {
    const res = await apiCheckInstallation();
    installStatus.value = res;
  } catch (error) {
    message.error('检查安装状态失败');
  }
}

function showInstallGuide() {
  Modal.info({
    title: '弱网工具安装指南',
    width: 600,
    content: `
      请按以下步骤部署弱网工具：

      1. 以管理员身份运行 PowerShell
      2. 确认后端服务已以管理员身份启动（需要管理员权限）
      3. 将 weaknet.exe 放置于项目 tools/weaknet/ 目录下
      4. 等待安装完成后刷新此页面

      说明：
      演示环境下弱网工具不实际影响网络流量，仅用于界面与交互演示。
    `,
  });
}

onMounted(() => {
  fetchStatus();
  loadPresets();
  loadCollectPlatforms();
  checkInstallation();
  // 每 5 秒刷新状态
  statusTimer = window.setInterval(fetchStatus, 5000);
});

onUnmounted(() => {
  if (statusTimer) {
    clearInterval(statusTimer);
  }
});
</script>

<style scoped lang="less">
@import '../platform/settings/layout.less';

.weaknet-container {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 16px;
}

.ml {
  margin-left: 8px;
}

.muted {
  color: var(--text-secondary);
}

.ellipsis {
  max-width: 420px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.summary {
  font-size: 12px;
  word-break: break-all;
}

.card-extra {
  display: flex;
  align-items: center;
  gap: 8px;
}

.extra-hint {
  margin-right: 4px;
  font-size: 12px;
  color: var(--text-muted);
}

.preset-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 12px;
}

.preset-card {
  height: 100%;
  cursor: pointer;
  transition:
    transform 180ms ease-out,
    box-shadow 180ms ease-out,
    border-color 180ms ease-out;

  &:hover {
    transform: translateY(-2px);
    box-shadow: var(--shadow-popup);
  }

  &.recommended {
    border-color: var(--hue-green);
  }

  &.customized {
    border-color: var(--hue-orange);
  }

  &.running {
    border-color: var(--hue-orange);
    background: rgba(var(--hue-orange-rgb), 0.08);
    box-shadow: 0 0 0 2px rgba(var(--hue-orange-rgb), 0.35);
  }

  &.disabled {
    cursor: not-allowed;
    opacity: 0.6;

    &:hover {
      transform: none;
      box-shadow: none;
    }
  }
}

.collect-meta {
  margin: 8px 0;
  font-size: 12px;
  color: var(--text-secondary);
}

.card-title {
  font-size: 14px;
}

.card-content {
  .card-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-bottom: 6px;

    :deep(.ant-tag) {
      margin: 0;
    }
  }

  .description {
    margin-bottom: 8px;
    font-size: 12px;
    color: var(--text-secondary);
    line-height: 1.6;
  }

  .params {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding-top: 8px;
    border-top: 1px dashed var(--border-color);
  }

  .param-item {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    color: var(--text-primary);

    .anticon {
      color: var(--hue-blue-text);
    }
  }
}

.custom-form {
  max-width: 1120px;
}

.syntax {
  margin: 0;
  padding: 12px;
  border: 1px solid var(--border-color);
  border-radius: 4px;
  background: var(--bg-card-alt);
  color: var(--text-primary);
  font-size: 12px;
}
</style>
