<template>
  <div class="control-tab">
    <div class="ctl-grid">
      <!-- 左列：镜像设置 + 演示 App 快捷 -->
      <div class="ctl-col">
        <a-card size="small" class="theme-card">
          <template #title>
            <span class="sec-title tint-indigo"><DesktopOutlined />镜像设置</span>
          </template>
          <a-form layout="vertical" size="small">
            <a-form-item label="缩放比例" style="margin-bottom: 16px">
              <a-slider
                :value="scale"
                :min="0.1"
                :max="1.0"
                :step="0.1"
                :marks="{ 0.3: '30%', 0.5: '50%', 0.8: '80%', 1.0: '100%' }"
                @change="(v) => $emit('update:scale', v)"
              />
            </a-form-item>

            <a-form-item label="刷新率" style="margin-bottom: 16px">
              <a-radio-group
                :value="refreshRate"
                button-style="solid"
                size="small"
                @change="(e) => $emit('update:refreshRate', e.target.value)"
              >
                <a-radio-button :value="500">2fps</a-radio-button>
                <a-radio-button :value="200">5fps</a-radio-button>
                <a-radio-button :value="100">10fps</a-radio-button>
              </a-radio-group>
            </a-form-item>

            <a-form-item style="margin-bottom: 0">
              <a-checkbox
                :checked="autoRefresh"
                @change="(e) => $emit('update:autoRefresh', e.target.checked)"
              >
                自动刷新
              </a-checkbox>
            </a-form-item>
          </a-form>
        </a-card>

        <a-card size="small" class="theme-card">
          <template #title>
            <span class="sec-title tint-purple"><ThunderboltOutlined />{{ DEMO_APP.label }} 快捷操作</span>
          </template>
          <a-space direction="vertical" style="width: 100%" size="middle">
            <a-button type="primary" :loading="launching" :disabled="!currentOnline" @click="launchApp" style="width: 100%; max-width: 280px">
              启动{{ DEMO_APP.label }}
            </a-button>

            <a-divider style="margin: 8px 0">混淆 ID 查找器</a-divider>

            <a-select
              v-model:value="findKind"
              size="small"
              placeholder="元素类型"
              style="width: 100%; max-width: 280px"
            >
              <a-select-option value="all">全部</a-select-option>
              <a-select-option value="album_tab">相册 Tab</a-select-option>
              <a-select-option value="album_circle">圆圈选择器</a-select-option>
              <a-select-option value="album_send">发送按钮</a-select-option>
            </a-select>

            <a-button
              type="primary"
              :loading="finding"
              :disabled="!currentOnline"
              @click="handleFind"
              style="width: 100%; max-width: 280px"
            >
              <template #icon><SearchOutlined /></template>
              扫描当前页面
            </a-button>

            <div v-if="results" class="find-results">
              <a-alert
                v-if="results.error"
                type="error"
                show-icon
                :message="results.error"
                style="margin-bottom: 12px"
              />
              <a-collapse v-else size="small" accordion>
                <a-collapse-panel
                  v-for="(list, kind) in results"
                  :key="kind"
                  :header="getKindLabel(String(kind))"
                >
                  <a-list v-if="list.length" size="small" :data-source="list">
                    <template #renderItem="{ item }">
                      <a-list-item>
                        <a-list-item-meta>
                          <template #title>
                            <a-typography-text
                              :type="item.confidence === 'high' ? 'success' : 'warning'"
                              copyable
                              code
                            >
                              {{ item.id || '(未找到)' }}
                            </a-typography-text>
                          </template>
                          <template #description>
                            <a-tag :color="getConfidenceColor(item.confidence)" size="small">
                              {{ item.confidence }}
                            </a-tag>
                            {{ item.reason }}
                          </template>
                        </a-list-item-meta>
                      </a-list-item>
                    </template>
                  </a-list>
                  <a-empty v-else description="未找到" :image="Empty.PRESENTED_IMAGE_SIMPLE" />
                </a-collapse-panel>
              </a-collapse>
            </div>
          </a-space>
        </a-card>
      </div>

      <!-- 右列：设备操作 -->
      <div class="ctl-col">
        <a-card size="small" class="theme-card">
          <template #title>
            <span class="sec-title tint-blue"><ControlOutlined />物理按键</span>
          </template>
          <div class="key-grid">
            <a-button @click="press('home')" :disabled="!currentOnline">
              <template #icon><HomeOutlined /></template>
              Home
            </a-button>
            <a-button @click="press('back')" :disabled="!currentOnline">
              <template #icon><RollbackOutlined /></template>
              Back
            </a-button>
            <a-button @click="press('recent')" :disabled="!currentOnline">
              <template #icon><AppstoreOutlined /></template>
              Recent
            </a-button>
            <a-button @click="press('volume_up')" :disabled="!currentOnline">
              <template #icon><SoundOutlined /></template>
              音量+
            </a-button>
            <a-button @click="press('volume_down')" :disabled="!currentOnline">
              <template #icon><SoundOutlined /></template>
              音量-
            </a-button>
            <a-button @click="press('power')" :disabled="!currentOnline">
              <template #icon><PoweroffOutlined /></template>
              电源
            </a-button>
          </div>
        </a-card>

        <a-card size="small" class="theme-card">
          <template #title>
            <span class="sec-title tint-cyan"><DragOutlined />滑动手势</span>
          </template>
          <div class="swipe-grid">
            <a-button block @click="swipe('up')" :disabled="!currentOnline">
              <template #icon><ArrowUpOutlined /></template>
              上滑
            </a-button>
            <a-button block @click="swipe('down')" :disabled="!currentOnline">
              <template #icon><ArrowDownOutlined /></template>
              下滑
            </a-button>
            <a-button block @click="swipe('left')" :disabled="!currentOnline">
              <template #icon><ArrowLeftOutlined /></template>
              左滑
            </a-button>
            <a-button block @click="swipe('right')" :disabled="!currentOnline">
              <template #icon><ArrowRightOutlined /></template>
              右滑
            </a-button>
          </div>
        </a-card>

        <a-card size="small" class="theme-card">
          <template #title>
            <span class="sec-title tint-green"><EditOutlined />文本输入</span>
          </template>
          <a-input-search
            v-model:value="inputText"
            placeholder="输入文本"
            enter-button="发送"
            :disabled="!currentOnline"
            @search="sendText"
          />
        </a-card>

        <a-card size="small" class="theme-card">
          <template #title>
            <span class="sec-title tint-orange"><AppstoreAddOutlined />App 管理</span>
          </template>
          <a-input
            v-model:value="packageName"
            :placeholder="DEMO_APP.package"
            style="margin-bottom: 12px"
            :disabled="!currentOnline"
          />
          <a-space :size="8">
            <a-button type="primary" :disabled="!packageName || !currentOnline" @click="startApp">
              <template #icon><PlayCircleOutlined /></template>
              启动
            </a-button>
            <a-button danger :disabled="!packageName || !currentOnline" @click="stopApp">
              <template #icon><StopOutlined /></template>
              停止
            </a-button>
          </a-space>
        </a-card>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { message, Empty } from 'ant-design-vue';
import {
  HomeOutlined,
  RollbackOutlined,
  AppstoreOutlined,
  AppstoreAddOutlined,
  SoundOutlined,
  PoweroffOutlined,
  ArrowUpOutlined,
  ArrowDownOutlined,
  ArrowLeftOutlined,
  ArrowRightOutlined,
  ControlOutlined,
  DesktopOutlined,
  DragOutlined,
  EditOutlined,
  SearchOutlined,
  PlayCircleOutlined,
  StopOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons-vue';
import { DEMO_APP } from '../demo/layout';
import { useAndroidDemo } from '../demo/store';

const props = defineProps<{
  device1: string;
  device2: string;
  online1?: boolean;
  online2?: boolean;
  info1?: any;
  info2?: any;
  scale: number;
  refreshRate: number;
  autoRefresh: boolean;
  activeDevice: 1 | 2;
}>();

const emit = defineEmits<{
  'update:scale': [value: number];
  'update:refreshRate': [value: number];
  'update:autoRefresh': [value: boolean];
  'update:activeDevice': [value: 1 | 2];
  refreshInfo: [slot?: 1 | 2];
  acted: [];
}>();

const demo = useAndroidDemo();

const inputText = ref('');
const packageName = ref(DEMO_APP.package);
const findKind = ref('all');
const finding = ref(false);
const launching = ref(false);
const results = ref<any>(null);

const currentDevice = computed(() => (props.activeDevice === 1 ? props.device1 : props.device2));
const currentOnline = computed(() => (props.activeDevice === 1 ? props.online1 : props.online2));
const currentInfo = computed(() => (props.activeDevice === 1 ? props.info1 : props.info2));

function act() {
  demo.tick(currentDevice.value);
  emit('acted');
}

function press(key: string) {
  if (!currentOnline.value) return;
  demo.press(currentDevice.value, key);
  message.success(`已按键: ${key}（演示）`);
  act();
}

function swipe(dir: string) {
  if (!currentOnline.value) return;
  const w = currentInfo.value?.width || 1080;
  const h = currentInfo.value?.height || 2400;
  let x1 = w / 2,
    y1 = h / 2,
    x2 = w / 2,
    y2 = h / 2;
  switch (dir) {
    case 'up':
      y1 = h * 0.8;
      y2 = h * 0.2;
      break;
    case 'down':
      y1 = h * 0.2;
      y2 = h * 0.8;
      break;
    case 'left':
      x1 = w * 0.8;
      x2 = w * 0.2;
      break;
    case 'right':
      x1 = w * 0.2;
      x2 = w * 0.8;
      break;
  }
  demo.swipe(currentDevice.value, x1, y1, x2, y2);
  message.success(`已滑动: ${dir}（演示）`);
  act();
}

function sendText() {
  if (!currentOnline.value || !inputText.value) return;
  demo.input(currentDevice.value, inputText.value);
  message.success('已输入（演示，当前页无输入框）');
  inputText.value = '';
  act();
}

function startApp() {
  if (!currentOnline.value || !packageName.value) return;
  demo.appStart(currentDevice.value, packageName.value);
  message.success(`已启动: ${packageName.value}（演示）`);
  window.setTimeout(() => emit('refreshInfo', props.activeDevice), 500);
  act();
}

function stopApp() {
  if (!currentOnline.value || !packageName.value) return;
  demo.appStop(currentDevice.value, packageName.value);
  message.success(`已停止: ${packageName.value}（演示）`);
  window.setTimeout(() => emit('refreshInfo', props.activeDevice), 500);
  act();
}

function launchApp() {
  packageName.value = DEMO_APP.package;
  launching.value = true;
  window.setTimeout(() => {
    startApp();
    launching.value = false;
  }, 400);
}

function handleFind() {
  if (!currentOnline.value) return;
  finding.value = true;
  results.value = null;
  window.setTimeout(() => {
    results.value = demo.findSelectors(currentDevice.value, findKind.value);
    finding.value = false;
    message.success('扫描完成（演示）');
  }, 500);
}

function getKindLabel(kind: string): string {
  const map: Record<string, string> = {
    album_tab: '相册 Tab',
    album_circle: '圆圈选择器',
    album_send: '发送按钮',
  };
  return map[kind] || kind;
}

function getConfidenceColor(c: string): string {
  const map: Record<string, string> = {
    high: 'green',
    medium: 'orange',
    low: 'default',
    none: 'red',
  };
  return map[c] || 'default';
}
</script>

<style scoped lang="less">
.control-tab {
  padding: 16px;
}

/* 按标签区实际宽度自动排成一列或两列（单屏时更宽） */
.ctl-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: 16px;
  align-items: start;
}

.ctl-col {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.key-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.swipe-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.find-results {
  max-height: 320px;
  overflow: auto;
  border: 1px solid var(--border-light);
  border-radius: 6px;
  padding: 8px;
}
</style>
