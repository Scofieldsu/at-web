<template>
  <a-card :class="bare ? 'mf-bare' : 'theme-card'" :bordered="!bare">
    <template v-if="!bare" #title>
      <span class="sec-title tint-purple"><SwapOutlined />{{ title }}</span>
    </template>
    <div class="mf-bar">
      <a-radio-group v-model:value="dir" size="small">
        <a-radio-button value="up"><span class="dir-dot up" />客户端上报（{{ upCount }}）</a-radio-button>
        <a-radio-button value="down"><span class="dir-dot down" />服务端下发（{{ downCount }}）</a-radio-button>
      </a-radio-group>
      <span class="mf-note">已过滤 health 类型</span>
      <span class="mf-grow" />
      <a-select
        v-model:value="typeFilter"
        class="mf-type"
        placeholder="全部类型"
        size="small"
        allow-clear
        :options="typeOptions"
      />
      <a-button size="small" :loading="loading" @click="emit('refresh')">刷新</a-button>
    </div>
    <div class="mf-scroll" :style="{ maxHeight: height }">
      <a-collapse v-if="shown.length" ghost :bordered="false" class="mf-collapse">
        <a-collapse-panel v-for="(m, i) in shown" :key="m.key ?? i">
          <template #header>
            <span class="mf-row">
              <span class="mf-time">{{ m.time }}</span>
              <code class="mf-kind">{{ m.type }}</code>
              <span class="mf-meta">{{ m.meta || '' }}</span>
              <span class="mf-copy" title="复制完整报文" @click.stop="copyText(toText(m.content), '已复制报文')">
                <CopyOutlined />
              </span>
            </span>
          </template>
          <pre class="mf-json" v-html="highlightJson(m.content)"></pre>
        </a-collapse-panel>
      </a-collapse>
      <a-empty v-else :image="simpleImage" :description="emptyText" />
    </div>
  </a-card>
</template>

<script lang="ts" setup>
  import { computed, ref, watch } from 'vue';
  import { Empty } from 'ant-design-vue';
  import { CopyOutlined, SwapOutlined } from '@ant-design/icons-vue';
  import { highlightJson } from '@/utils/jsonHighlight';
  import { copyText, toText } from './clipboard';

  /** 一条消息：up = 客户端上报（client→server），否则服务端下发 */
  export interface FlowMsg {
    key?: string | number;
    time: string;
    up: boolean;
    type: string;
    meta?: string;
    content: unknown;
  }

  const props = withDefaults(
    defineProps<{
      messages: FlowMsg[];
      loading?: boolean;
      /** 不带卡片外框（放进标签页时用） */
      bare?: boolean;
      title?: string;
      height?: string;
      emptyText?: string;
    }>(),
    { loading: false, bare: false, title: '消息流', height: 'calc(100vh - 420px)', emptyText: '暂无消息' },
  );
  const emit = defineEmits<{ refresh: [] }>();

  const simpleImage = Empty.PRESENTED_IMAGE_SIMPLE;
  const dir = ref<'up' | 'down'>('up');
  const typeFilter = ref<string>();

  // 心跳（type 含 health）刷屏，计数和类型下拉都不算它
  const visible = computed(() =>
    props.messages.filter((m) => !String(m.type || '').toLowerCase().includes('health')),
  );
  const upCount = computed(() => visible.value.filter((m) => m.up).length);
  const downCount = computed(() => visible.value.length - upCount.value);
  const inDir = computed(() => visible.value.filter((m) => m.up === (dir.value === 'up')));
  const typeOptions = computed(() =>
    [...new Set(inDir.value.map((m) => m.type).filter(Boolean))].sort().map((t) => ({ label: t, value: t })),
  );
  const shown = computed(() =>
    typeFilter.value ? inDir.value.filter((m) => m.type === typeFilter.value) : inDir.value,
  );

  watch(dir, () => {
    typeFilter.value = undefined;
  });
</script>

<style lang="less" scoped>
  .mf-bare.ant-card {
    border: 0;
    background: transparent;
    box-shadow: none;
  }

  .mf-bare > :deep(.ant-card-body) {
    padding: 0 !important;
  }

  .mf-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;

    /* 全局把单选按钮撑到默认控件高度，这里和同行的小号按钮对齐 */
    :deep(.ant-radio-button-wrapper) {
      height: var(--vben-control-height-sm) !important;
      font-size: 12px !important;
      line-height: calc(var(--vben-control-height-sm) - 2px) !important;
    }
  }

  .dir-dot {
    display: inline-block;
    width: 6px;
    height: 6px;
    margin-right: 6px;
    border-radius: 50%;
    vertical-align: 1px;

    &.up {
      background: var(--hue-green);
    }

    &.down {
      background: var(--hue-blue);
    }
  }

  .mf-note {
    color: var(--text-muted);
    font-size: 12px;
  }

  .mf-grow {
    flex: 1;
  }

  .mf-type {
    width: 200px;

    :deep(input) {
      min-width: 0;
    }
  }

  .mf-scroll {
    min-height: 160px;
    padding-right: 4px;
    overflow-y: auto;
  }

  .mf-collapse :deep(.ant-collapse-item) {
    border-bottom: 1px solid var(--border-color);
  }

  .mf-collapse :deep(.ant-collapse-header) {
    padding: 8px 0 !important;
    font-size: var(--vben-font-size-base);
  }

  .mf-collapse :deep(.ant-collapse-content-box) {
    display: block;
    padding: 0 !important;
    text-align: left;
  }

  .mf-row {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    min-width: 0;
  }

  .mf-time {
    flex-shrink: 0;
    color: var(--text-muted);
    font-size: var(--vben-font-size-sm);
    font-variant-numeric: tabular-nums;
  }

  .mf-kind {
    flex-shrink: 0;
    color: var(--accent);
    font-size: var(--vben-font-size-base);
    font-weight: 600;
  }

  .mf-meta {
    overflow: hidden;
    color: var(--text-muted);
    font-size: var(--vben-font-size-sm);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .mf-copy {
    flex-shrink: 0;
    margin-left: auto;
    padding: 0 4px;
    color: var(--text-muted);
    font-size: var(--vben-font-size-sm);
    cursor: pointer;

    &:hover {
      color: var(--accent);
    }
  }

  .mf-json {
    display: block;
    box-sizing: border-box;
    width: 100%;
    max-height: 280px;
    margin: 0 0 8px;
    padding: 12px;
    overflow: auto;
    border: 1px solid var(--border-color);
    border-radius: 6px;
    background: var(--bg-card-alt);
    color: var(--text-primary);
    font-family: 'SF Mono', Consolas, monospace;
    font-size: var(--vben-font-size-sm);
    line-height: 1.6;
    text-align: left;
    white-space: pre;
  }

  .mf-json :deep(.jv-key) {
    color: var(--hue-blue-text);
  }

  .mf-json :deep(.jv-string) {
    color: var(--hue-green-text);
  }

  .mf-json :deep(.jv-number) {
    color: var(--hue-orange-text);
  }

  .mf-json :deep(.jv-bool) {
    color: var(--accent);
  }

  .mf-json :deep(.jv-null) {
    color: var(--text-muted);
    font-style: italic;
  }
</style>
