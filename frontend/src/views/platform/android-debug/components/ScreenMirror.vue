<template>
  <a-card :bordered="false" size="small" class="mirror-card">
    <template #title>
      <a-space size="small">
        <span>实时画面</span>
        <a-tag v-if="autoRefresh" color="processing" size="small">自动刷新</a-tag>
        <a-tag v-if="online" color="orange" size="small">演示</a-tag>
      </a-space>
    </template>
    <template #extra>
      <a-space size="small">
        <a-tooltip title="刷新画面">
          <a-button size="small" type="text" :loading="loading" :disabled="!online" @click="refresh">
            <template #icon><ReloadOutlined /></template>
          </a-button>
        </a-tooltip>
        <a-tooltip title="保存截图">
          <a-button size="small" type="text" :disabled="!online || !dev" @click="download">
            <template #icon><DownloadOutlined /></template>
          </a-button>
        </a-tooltip>
      </a-space>
    </template>

    <div class="mirror-viewport">
      <div v-if="!online" class="mirror-placeholder">
        <a-empty description="未连接设备">
          <template #image><MobileOutlined class="placeholder-icon" /></template>
        </a-empty>
      </div>

      <div v-else-if="dev" class="phone-frame" :class="frameClass" :style="{ '--frame-rgb': frameRgb }">
        <div class="phone-notch" v-if="dev.hasNotch"></div>
        <div
          class="phone-screen"
          :style="{ width: `${dispW}px`, height: `${dispH}px` }"
          @click="onClick"
          @mousemove="onMove"
          @mouseleave="hover = null"
        >
          <DemoScreen :dev="dev" :state="pageState" :scale="scale" :clickable="clickable" />

          <!-- 元素查看器选中节点的边界框 -->
          <div v-if="boxStyle" class="highlight-box" :style="boxStyle" />

          <!-- 坐标提示 -->
          <div v-if="hover" class="coord-badge">{{ hover.x }}, {{ hover.y }}</div>

          <!-- 非点击模式提示 -->
          <div v-if="!clickable" class="inspector-mode-tip">
            <EyeOutlined /> 查看模式（点击无效）
          </div>
        </div>
        <div class="phone-button"></div>
      </div>
    </div>

    <div class="mirror-footer">
      <a-space size="small" :wrap="false">
        <a-tag v-if="dev">{{ dev.width }}×{{ dev.height }}</a-tag>
        <a-tag>显示 {{ Math.round(scale * 100) }}%</a-tag>
        <span v-if="online && clickable" class="hint"><BulbOutlined /> 点击画面可直接操作设备（演示）</span>
      </a-space>
    </div>
  </a-card>
</template>

<script setup lang="ts">
import { ref, computed, watch, onUnmounted } from 'vue';
import { message } from 'ant-design-vue';
import { BulbOutlined, ReloadOutlined, DownloadOutlined, MobileOutlined, EyeOutlined } from '@ant-design/icons-vue';
import DemoScreen from '../demo/DemoScreen.vue';
import { deviceByUdid } from '../demo/devices';
import type { PageState } from '../demo/layout';
import { renderSnapshot } from '../demo/snapshot';
import { useAndroidDemo } from '../demo/store';

const props = withDefaults(
  defineProps<{
    device: string;
    online?: boolean;
    scale?: number;
    refreshRate?: number;
    autoRefresh?: boolean;
    highlightBounds?: number[] | null;
    clickable?: boolean; // 是否允许点击操作设备
    frameRgb?: string; // 边框颜色（"r, g, b" 或主题变量 var(--hue-*-rgb)），用于区分不同设备
  }>(),
  {
    scale: 0.3,
    refreshRate: 200,
    autoRefresh: false,
    highlightBounds: null,
    clickable: true,
    frameRgb: 'var(--hue-slate-rgb)',
  },
);

const emit = defineEmits<{
  displayWidth: [width: number]; // 上报实际显示宽度（含边框）
}>();

const demo = useAndroidDemo();
const loading = ref(false);
const hover = ref<{ x: number; y: number } | null>(null);

let timer: number | null = null;

const dev = computed(() => deviceByUdid(props.device));
const pageState = computed<PageState>(
  () => demo.devices[props.device]?.state ?? { page: 'home', albumTab: 'all', selected: [], battery: 80 },
);

const dispW = computed(() => (dev.value ? Math.round(dev.value.width * props.scale) : 0));
const dispH = computed(() => (dev.value ? Math.round(dev.value.height * props.scale) : 0));

// 根据分辨率判断手机类型和边框样式
const frameClass = computed(() => {
  if (!dev.value) return 'frame-normal';
  const ratio = dev.value.width / dev.value.height;
  if (ratio > 0.5) return 'frame-tablet'; // 平板
  if (dev.value.height > 2400) return 'frame-tall'; // 超长屏
  return 'frame-normal'; // 常规手机
});

const boxStyle = computed(() => {
  const b = props.highlightBounds;
  if (!b || b.length !== 4 || !dev.value) return null;
  const [x1, y1, x2, y2] = b;
  return {
    left: `${x1 * props.scale}px`,
    top: `${y1 * props.scale}px`,
    width: `${(x2 - x1) * props.scale}px`,
    height: `${(y2 - y1) * props.scale}px`,
  };
});

// 连接 / 断开 / 换设备 / 缩放变化时，同步上报显示宽度（父组件据此对齐下拉框）
watch(
  () => [props.device, props.online, props.scale] as const,
  () => {
    if (props.online && dev.value) {
      // 屏幕宽度 + 左右边框 padding (8*2) + 外框圆角导致的视觉宽度 (~16)
      emit('displayWidth', dispW.value + 32);
      if (props.autoRefresh) start();
    } else {
      stop();
    }
  },
  { immediate: true },
);

watch(
  () => [props.autoRefresh, props.refreshRate] as const,
  ([auto]) => {
    stop();
    if (auto && props.online) start();
  },
);

/** 手动刷新：模拟重新抓取一帧画面（frame 自增触发镜像重绘） */
function refresh() {
  if (!props.device || !props.online) return;
  loading.value = true;
  demo.tick(props.device);
  window.setTimeout(() => (loading.value = false), 120);
}

function start() {
  stop();
  timer = window.setInterval(() => demo.tick(props.device), props.refreshRate);
}

function stop() {
  if (timer !== null) {
    clearInterval(timer);
    timer = null;
  }
}

function toDeviceCoords(e: MouseEvent) {
  const el = e.currentTarget as HTMLElement;
  const rect = el.getBoundingClientRect();
  return {
    x: Math.round((e.clientX - rect.left) / props.scale),
    y: Math.round((e.clientY - rect.top) / props.scale),
  };
}

function onClick(e: MouseEvent) {
  if (!props.online || !props.clickable) return; // 查看模式不触发点击
  const { x, y } = toDeviceCoords(e);
  demo.click(props.device, x, y);
  message.success(`已点击 (${x}, ${y})（演示）`);
  demo.tick(props.device);
}

function onMove(e: MouseEvent) {
  hover.value = toDeviceCoords(e);
}

function download() {
  if (!props.online || !dev.value) return;
  const url = renderSnapshot(pageState.value, dev.value, props.scale);
  if (!url) {
    message.error('截图失败：浏览器不支持 canvas');
    return;
  }
  const a = document.createElement('a');
  a.href = url;
  a.download = `screenshot-${Date.now()}.png`;
  a.click();
}

onUnmounted(stop);

defineExpose({ refresh });
</script>

<style scoped lang="less">
.mirror-card {
  height: 100%;

  :deep(.ant-card-body) {
    padding: 12px;
  }
}

.mirror-viewport {
  display: flex;
  justify-content: center;
  background: var(--bg-card-alt);
  border: 1px solid var(--border-light);
  border-radius: 8px;
  padding: 16px 8px;
}

.mirror-placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 280px;
  min-height: 480px;
}

.placeholder-icon {
  font-size: 48px;
  color: var(--text-disabled);
}

/* 手机边框 */
.phone-frame {
  position: relative;
  padding: 14px 8px 18px;
  background: rgb(var(--frame-rgb));
  border-radius: 32px;
  box-shadow:
    0 8px 24px rgba(var(--frame-rgb), 0.3),
    0 0 0 2px rgba(var(--frame-rgb), 0.45);

  &.frame-tablet {
    border-radius: 24px;
    padding: 12px;
  }

  &.frame-tall {
    border-radius: 36px;
  }
}

/* 刘海 */
.phone-notch {
  position: absolute;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 120px;
  height: 24px;
  background: rgb(var(--frame-rgb));
  border-radius: 0 0 16px 16px;
  z-index: 10;

  &::before {
    content: '';
    position: absolute;
    top: 8px;
    left: 50%;
    transform: translateX(-50%);
    width: 6px;
    height: 6px;
    background: rgb(var(--hue-slate-rgb));
    border-radius: 50%;
  }
}

/* Home 按钮 */
.phone-button {
  position: absolute;
  bottom: 6px;
  left: 50%;
  transform: translateX(-50%);
  width: 40px;
  height: 4px;
  background: var(--bg-card);
  opacity: 0.35;
  border-radius: 2px;
}

.phone-screen {
  position: relative;
  line-height: 0;
  background: rgb(var(--hue-slate-rgb));
  border-radius: 4px;
  overflow: hidden;
  cursor: crosshair;
}

.highlight-box {
  position: absolute;
  border: 2px solid var(--hue-red);
  background: rgba(var(--hue-red-rgb), 0.15);
  pointer-events: none;
  transition:
    left 150ms ease-out,
    top 150ms ease-out,
    width 150ms ease-out,
    height 150ms ease-out;
  box-shadow: 0 0 8px rgba(var(--hue-red-rgb), 0.5);
  z-index: 15;
}

.coord-badge {
  position: absolute;
  top: 6px;
  left: 6px;
  padding: 3px 8px;
  background: var(--bg-popup);
  border: 1px solid var(--border-color);
  box-shadow: var(--shadow-popup);
  color: var(--text-primary);
  font-size: 11px;
  font-family: 'Consolas', monospace;
  border-radius: 4px;
  pointer-events: none;
  line-height: 1.5;
  z-index: 10;
}

.inspector-mode-tip {
  position: absolute;
  bottom: 8px;
  left: 50%;
  transform: translateX(-50%);
  padding: 4px 12px;
  background: var(--accent);
  color: var(--accent-contrast);
  font-size: 12px;
  border-radius: 12px;
  pointer-events: none;
  white-space: nowrap;
  z-index: 10;
}

.mirror-footer {
  margin-top: 10px;
  text-align: center;

  .hint {
    font-size: 12px;
    color: var(--text-secondary);
  }
}
</style>
