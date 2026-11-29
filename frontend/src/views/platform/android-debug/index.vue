<template>
  <div class="page android-page">
    <!-- 顶部设备选择栏 -->
    <div class="device-bar">
      <div class="device-controls">
        <!-- 设备1控制区 -->
        <div class="device-control-group slot-1" :style="{ width: `${displayWidth1}px` }">
          <div class="control-row">
            <span class="control-label"><span class="frame-dot"></span>设备 1</span>
            <a-select
              v-model:value="device1"
              placeholder="选择设备"
              class="device-dropdown"
              size="small"
              :loading="devicesLoading"
              :dropdown-match-select-width="false"
            >
              <a-select-option v-for="dev in devices" :key="dev.udid" :value="dev.udid">
                <div class="device-option">
                  <a-badge :status="dev.online ? 'success' : 'default'" />
                  <span class="device-name">{{ dev.name }}</span>
                  <span class="udid-text">{{ dev.udid }}</span>
                </div>
              </a-select-option>
            </a-select>
          </div>
          <div class="control-buttons">
            <a-button
              type="primary"
              size="small"
              :loading="connecting1"
              :disabled="!device1 || online1"
              @click="() => connect(1)"
            >
              {{ online1 ? '已连接' : '连接' }}
            </a-button>
            <a-button size="small" :disabled="!online1" @click="() => disconnect(1)">
              断开
            </a-button>
          </div>
          <!-- 设备1状态 -->
          <div v-if="info1.width" class="device-status">
            <a-tag>{{ info1.width }}×{{ info1.height }}</a-tag>
            <a-tag v-if="info1.sdk">{{ getAndroidVersion(info1.sdk) }}</a-tag>
            <a-tag v-if="info1.current_app?.activity" :title="info1.current_app.activity">
              {{ getActivityShortName(info1.current_app.activity) }}
            </a-tag>
            <a-tag v-if="info1.cpu_percent !== undefined">CPU {{ info1.cpu_percent }}%</a-tag>
            <a-tag v-if="info1.memory_mb">内存 {{ info1.memory_mb }}MB</a-tag>
          </div>
        </div>

        <!-- 设备2控制区（双屏时显示） -->
        <div v-if="dual" class="device-control-group slot-2" :style="{ width: `${displayWidth2}px` }">
          <div class="control-row">
            <span class="control-label"><span class="frame-dot"></span>设备 2</span>
            <a-select
              v-model:value="device2"
              placeholder="选择设备"
              class="device-dropdown"
              size="small"
              :loading="devicesLoading"
              :dropdown-match-select-width="false"
            >
              <a-select-option v-for="dev in devices" :key="dev.udid" :value="dev.udid">
                <div class="device-option">
                  <a-badge :status="dev.online ? 'success' : 'default'" />
                  <span class="device-name">{{ dev.name }}</span>
                  <span class="udid-text">{{ dev.udid }}</span>
                </div>
              </a-select-option>
            </a-select>
          </div>
          <div class="control-buttons">
            <a-button
              type="primary"
              size="small"
              :loading="connecting2"
              :disabled="!device2 || online2"
              @click="() => connect(2)"
            >
              {{ online2 ? '已连接' : '连接' }}
            </a-button>
            <a-button size="small" :disabled="!online2" @click="() => disconnect(2)">
              断开
            </a-button>
          </div>
          <!-- 设备2状态 -->
          <div v-if="info2.width" class="device-status">
            <a-tag>{{ info2.width }}×{{ info2.height }}</a-tag>
            <a-tag v-if="info2.sdk">{{ getAndroidVersion(info2.sdk) }}</a-tag>
            <a-tag v-if="info2.current_app?.activity" :title="info2.current_app.activity">
              {{ getActivityShortName(info2.current_app.activity) }}
            </a-tag>
            <a-tag v-if="info2.cpu_percent !== undefined">CPU {{ info2.cpu_percent }}%</a-tag>
            <a-tag v-if="info2.memory_mb">内存 {{ info2.memory_mb }}MB</a-tag>
          </div>
        </div>

        <!-- 演示说明 + 单屏 / 双屏 + 刷新 -->
        <div class="refresh-control">
          <a-tooltip :title="DEMO_TIP" placement="bottomRight">
            <a-tag color="orange" class="demo-tag"><InfoCircleOutlined /> 演示模式 · 虚拟设备</a-tag>
          </a-tooltip>
          <a-radio-group v-model:value="screenMode" size="small">
            <a-radio-button value="single">单屏</a-radio-button>
            <a-radio-button value="dual">双屏</a-radio-button>
          </a-radio-group>
          <a-button size="small" :loading="devicesLoading" @click="loadDevices">
            <template #icon><ReloadOutlined /></template>
            刷新设备列表
          </a-button>
        </div>
      </div>
    </div>

    <!-- 主体布局：左侧镜像，右侧Tab -->
    <div class="debug-body">
      <div class="mirrors-pane">
        <ScreenMirror
          v-if="device1"
          ref="mirror1"
          :device="device1"
          :online="online1"
          :scale="scale"
          :refresh-rate="refreshRate"
          :auto-refresh="autoRefresh"
          :highlight-bounds="activeDevice === 1 ? highlightBounds : null"
          :clickable="activeTab !== 'inspector'"
          frame-rgb="var(--hue-indigo-rgb)"
          @display-width="(w) => onDisplayWidth(1, w)"
        />
        <ScreenMirror
          v-if="dual && device2"
          ref="mirror2"
          :device="device2"
          :online="online2"
          :scale="scale"
          :refresh-rate="refreshRate"
          :auto-refresh="autoRefresh"
          :highlight-bounds="activeDevice === 2 ? highlightBounds : null"
          :clickable="activeTab !== 'inspector'"
          frame-rgb="var(--hue-orange-rgb)"
          @display-width="(w) => onDisplayWidth(2, w)"
        />
      </div>

      <!-- 右侧：Tab，当前操作设备放在标签栏右侧，3 个标签共用 -->
      <div class="tabs-pane">
        <a-tabs v-model:activeKey="activeTab" class="control-tabs">
          <template #rightExtra>
            <div class="device-switcher">
              <span class="switcher-label">当前操作设备</span>
              <a-radio-group v-model:value="activeDevice" size="small" button-style="solid">
                <a-radio-button :value="1" :disabled="!online1">
                  <span class="sw-dot slot-1" :class="{ on: online1 }"></span>设备 1
                </a-radio-button>
                <a-radio-button v-if="dual" :value="2" :disabled="!online2">
                  <span class="sw-dot slot-2" :class="{ on: online2 }"></span>设备 2
                </a-radio-button>
              </a-radio-group>
            </div>
          </template>

          <a-tab-pane key="control">
            <template #tab>
              <span class="tab-label"><SettingOutlined />操作与设置</span>
            </template>
            <DeviceControlTab
              v-model:scale="scale"
              v-model:refresh-rate="refreshRate"
              v-model:auto-refresh="autoRefresh"
              v-model:active-device="activeDevice"
              :device1="device1"
              :device2="device2"
              :online1="online1"
              :online2="online2"
              :info1="info1"
              :info2="info2"
              @refresh-info="refreshInfo"
              @acted="onActed"
            />
          </a-tab-pane>

          <a-tab-pane key="inspector">
            <template #tab>
              <span class="tab-label"><ApartmentOutlined />元素查看</span>
            </template>
            <ElementViewer
              v-model:active-device="activeDevice"
              :device1="device1"
              :device2="device2"
              :online1="online1"
              :online2="online2"
              @select="onNodeSelect"
            />
          </a-tab-pane>

          <a-tab-pane key="files">
            <template #tab>
              <span class="tab-label"><FolderOutlined />文件操作</span>
            </template>
            <FileManager
              v-model:active-device="activeDevice"
              :device1="device1"
              :device2="device2"
              :online1="online1"
              :online2="online2"
            />
          </a-tab-pane>
        </a-tabs>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue';
import { message } from 'ant-design-vue';
import {
  ApartmentOutlined,
  FolderOutlined,
  InfoCircleOutlined,
  ReloadOutlined,
  SettingOutlined,
} from '@ant-design/icons-vue';
import ScreenMirror from './components/ScreenMirror.vue';
import DeviceControlTab from './components/DeviceControlTab.vue';
import ElementViewer from './components/ElementViewer.vue';
import FileManager from './components/FileManager.vue';
import { deviceByUdid } from './demo/devices';
import { useAndroidDemo } from './demo/store';

const DEMO_TIP =
  '演示环境未连接真实 Android 设备，这里的两台机器是虚拟设备：实时画面、按键、滑动、相册选择、UI 层级树、混淆 ID 查找等均在浏览器内存里模拟，用于演示调试流程与界面。';

const demo = useAndroidDemo();

const activeTab = ref('control');
const activeDevice = ref<1 | 2>(1); // 当前操作哪个设备

// 单屏只显示设备 1（下拉里可选任意设备），右侧标签区更宽
const SCREEN_KEY = 'at-web.android.screenMode';
const screenMode = ref<'single' | 'dual'>(localStorage.getItem(SCREEN_KEY) === 'single' ? 'single' : 'dual');
const dual = computed(() => screenMode.value === 'dual');
watch(screenMode, (v) => {
  localStorage.setItem(SCREEN_KEY, v);
  if (v === 'single') {
    activeDevice.value = 1;
    highlightBounds.value = null;
  }
});

const devices = ref<ReturnType<typeof demo.list>>([]);
const devicesLoading = ref(false);

const device1 = ref('');
const device2 = ref('');
const connecting1 = ref(false);
const connecting2 = ref(false);

const scale = ref(0.3);
const refreshRate = ref(200);
const autoRefresh = ref(false);
const highlightBounds = ref<number[] | null>(null);

const mirror1 = ref();
const mirror2 = ref();

// 镜像实际显示宽度（用于驱动下拉框宽度）
const displayWidth1 = ref(280);
const displayWidth2 = ref(280);

// 在线状态 / 设备详情直接读演示 store（响应式），未连接时详情为空，与真实接口 404 时一致
const online1 = computed(() => demo.devices[device1.value]?.online || false);
const online2 = computed(() => demo.devices[device2.value]?.online || false);

function infoOf(udid: string, online: boolean): Record<string, any> {
  const dev = deviceByUdid(udid);
  const rt = demo.devices[udid];
  if (!dev || !rt || !online) return {};
  return { width: dev.width, height: dev.height, sdk: dev.sdk, current_app: rt.currentApp, ...demo.stats(udid) };
}
const info1 = computed(() => infoOf(device1.value, online1.value));
const info2 = computed(() => infoOf(device2.value, online2.value));

onMounted(() => {
  loadDevices();
});

function loadDevices() {
  devicesLoading.value = true;
  window.setTimeout(() => {
    devices.value = demo.list();
    if (devices.value.length > 0 && !device1.value) {
      device1.value = devices.value[0].udid;
    }
    if (devices.value.length > 1 && !device2.value) {
      device2.value = devices.value[1].udid;
    }
    refreshInfo();
    devicesLoading.value = false;
  }, 200);
}

function connect(slot: 1 | 2) {
  const udid = slot === 1 ? device1.value : device2.value;
  if (!udid) return;
  const connecting = slot === 1 ? connecting1 : connecting2;
  connecting.value = true;
  window.setTimeout(() => {
    demo.connect(udid);
    devices.value = demo.list();
    message.success(`设备 ${slot} 连接成功（演示）`);
    connecting.value = false;
  }, 500);
}

function disconnect(slot: 1 | 2) {
  const udid = slot === 1 ? device1.value : device2.value;
  if (!udid) return;
  demo.disconnect(udid);
  devices.value = demo.list();
  message.success(`设备 ${slot} 已断开`);
}

/** 演示：详情来自响应式 store，这里只让镜像重绘一帧（负载数字随之刷新） */
function refreshInfo(slot?: 1 | 2) {
  if ((slot === 1 || !slot) && device1.value) demo.tick(device1.value);
  if ((slot === 2 || !slot) && device2.value) demo.tick(device2.value);
}

function onDisplayWidth(slot: 1 | 2, width: number) {
  if (slot === 1) displayWidth1.value = width;
  else displayWidth2.value = width;
}

function onNodeSelect(bounds: number[]) {
  highlightBounds.value = bounds.length === 4 ? bounds : null;
}

// Android SDK 版本映射
const sdkVersionMap: Record<number, string> = {
  21: 'Android 5.0',
  22: 'Android 5.1',
  23: 'Android 6.0',
  24: 'Android 7.0',
  25: 'Android 7.1',
  26: 'Android 8.0',
  27: 'Android 8.1',
  28: 'Android 9',
  29: 'Android 10',
  30: 'Android 11',
  31: 'Android 12',
  32: 'Android 12L',
  33: 'Android 13',
  34: 'Android 14',
  35: 'Android 15',
  36: 'Android 16',
};

function getAndroidVersion(sdk: number): string {
  const version = sdkVersionMap[sdk] || 'Android';
  return `${version} (SDK ${sdk})`;
}

function getActivityShortName(activity: string): string {
  if (!activity) return '';
  // 只显示最后一段类名，如 .ui.MainActivity -> MainActivity
  const parts = activity.split('.');
  return parts[parts.length - 1];
}

function onActed() {
  const ref = activeDevice.value === 1 ? mirror1.value : mirror2.value;
  if (ref?.refresh) window.setTimeout(() => ref.refresh(), 200);
}
</script>

<style scoped lang="less">
.page {
  padding: 16px;
}

/* 两个设备槽位的识别色：控制区圆点、镜像边框、切换器圆点一一对应 */
.slot-1 {
  --slot-rgb: var(--hue-indigo-rgb);
}

.slot-2 {
  --slot-rgb: var(--hue-orange-rgb);
}

.device-bar {
  margin-bottom: 12px;
  padding: 12px 16px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  background: var(--bg-card);
}

.device-controls {
  display: flex;
  gap: 16px;
  align-items: flex-start;
}

.device-control-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 0 0 auto;
  min-width: 260px; /* 未连接时的兜底宽度 */

  .control-row {
    display: flex;
    gap: 8px;
    align-items: center;
    min-width: 0;
  }

  .control-label {
    display: inline-flex;
    flex-shrink: 0;
    align-items: center;
    gap: 6px;
    color: var(--text-primary);
    font-size: 13px;
    font-weight: 600;
  }

  /* 与镜像边框同色的小圆点，一眼对应上下两块 */
  .frame-dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    flex-shrink: 0;
    background: rgb(var(--slot-rgb));
    box-shadow: 0 0 0 3px rgba(var(--slot-rgb), 0.18);
  }

  /* 宽度跟随容器（由镜像实际显示宽度驱动） */
  .device-dropdown {
    flex: 1;
    min-width: 0;

    :deep(.ant-select-selector) {
      border-color: rgba(var(--slot-rgb), 0.55) !important;
    }

    /* 选中值显示区域：截断过长内容，垂直居中 */
    :deep(.ant-select-selection-item) {
      display: flex !important;
      align-items: center;
    }

    /* 选中值内部结构 */
    :deep(.device-option) {
      display: flex;
      align-items: center;
      gap: 8px;
      width: 100%;
      overflow: hidden;

      .device-name {
        flex-shrink: 0;
      }

      .udid-text {
        margin-left: auto;
        padding-left: 8px;
        flex-shrink: 1;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    }
  }

  .control-buttons {
    display: flex;
    gap: 8px;
  }

  .device-status {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;

    :deep(.ant-tag) {
      margin: 0;
    }
  }
}

/* 下拉面板不受选择框宽度限制（dropdownMatchSelectWidth=false），
   这样完整 UDID 不会被窄框截断 */
:global(.ant-select-dropdown) {
  .device-option {
    display: flex;
    align-items: center;
    gap: 8px;
    white-space: nowrap;
  }
}

.refresh-control {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-left: auto;

  .demo-tag {
    margin: 0;
    cursor: help;
  }
}

.device-option {
  display: flex;
  align-items: center;
  gap: 8px;
  overflow: hidden;

  .device-name {
    flex-shrink: 0;
    font-weight: 500;
  }

  .udid-text {
    margin-left: auto;
    font-size: 11px;
    color: var(--text-secondary);
    font-family: monospace;
    white-space: nowrap;
  }
}

.debug-body {
  display: flex;
  gap: 16px;
  height: calc(100vh - 290px);
  min-height: 520px;
  overflow: hidden; /* 外层不滚动 */
}

.mirrors-pane {
  display: flex;
  gap: 16px;
  flex: 0 0 auto;
  align-items: flex-start;
  overflow-y: auto; /* 镜像区独立滚动 */
  overflow-x: hidden;
  max-height: 100%;
  padding-right: 8px; /* 为滚动条留空间 */
}

.tabs-pane {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  height: 100%; /* 占满父容器高度 */
  overflow: hidden; /* Tab 区域内部自己管理滚动 */
}

.device-switcher {
  display: flex;
  gap: 8px;
  align-items: center;

  .switcher-label {
    color: var(--text-secondary);
    font-size: 12px;
  }

  .sw-dot {
    display: inline-block;
    width: 7px;
    height: 7px;
    margin-right: 6px;
    border-radius: 50%;
    vertical-align: 1px;
    background: var(--text-disabled);

    &.on {
      background: rgb(var(--slot-rgb));
    }
  }
}

/* 中心页 FlowTabs 的 :deep 标签样式会透到这里的嵌套标签，前缀加 .android-page 提高优先级；
   用 > 限定只作用于本层标签，不影响子组件里的标签 */
.android-page .control-tabs.ant-tabs {
  height: 100%;
  display: flex;
  flex-direction: column;

  > :deep(.ant-tabs-nav) {
    flex-shrink: 0;
    margin-bottom: 0;
  }

  > :deep(.ant-tabs-nav .ant-tabs-tab) {
    margin: 0 4px 0 0;
    padding: 8px 14px;
    border-radius: 6px 6px 0 0;
    color: var(--text-secondary);
  }

  > :deep(.ant-tabs-nav .ant-tabs-tab.ant-tabs-tab-active) {
    background: var(--bg-card);
    box-shadow:
      inset 0 -2px 0 var(--accent),
      inset 0 0 0 1px var(--border-color);
  }

  > :deep(.ant-tabs-nav .ant-tabs-tab.ant-tabs-tab-active .ant-tabs-tab-btn) {
    color: var(--accent);
    font-weight: 600;
  }

  > :deep(.ant-tabs-content-holder) {
    flex: 1;
    min-height: 0;
    overflow: hidden;
    border: 1px solid var(--border-color);
    border-top: none;
    border-radius: 0 0 8px 8px;
    background: var(--bg-card);
  }

  > :deep(.ant-tabs-content-holder > .ant-tabs-content) {
    height: 100%;
    overflow: auto;
  }

  > :deep(.ant-tabs-content-holder > .ant-tabs-content > .ant-tabs-tabpane) {
    height: 100%;
    overflow: auto;
  }

  .tab-label {
    display: inline-flex;
    gap: 6px;
    align-items: center;
    font-size: 14px;
    font-weight: 500;
  }
}
</style>
