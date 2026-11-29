<template>
  <a-card class="theme-card log-events-card">
    <a-tabs v-model:activeKey="tab" size="small" class="le-tabs">
      <a-tab-pane v-if="hasRecords" key="records">
        <template #tab>
          <span class="le-tab"><HistoryOutlined />{{ recordsTitle }}<span class="le-count">{{ recordsCount }}</span></span>
        </template>
        <slot name="records"></slot>
      </a-tab-pane>
      <a-tab-pane key="events">
        <template #tab>
          <span class="le-tab"><FileSearchOutlined />{{ title }}<span class="le-count">{{ events.length }}</span></span>
        </template>
        <div class="le-meta">
          <span class="le-label">关键词</span>
          <template v-if="keywords.length">
            <a-checkable-tag
              v-for="k in keywords"
              :key="k"
              :checked="kwFilter === k"
              @change="(on: boolean) => (kwFilter = on ? k : '')"
            >
              {{ k }}
            </a-checkable-tag>
            <span v-if="kwFilter" class="le-muted">只看「{{ kwFilter }}」{{ rows.length }} / {{ events.length }} 条，再点一次取消</span>
          </template>
          <span v-else class="le-muted">{{ keywordsEmptyText }}</span>
        </div>
        <div v-if="logFile || hint" class="le-path">
          <span v-if="logFile" class="mono">{{ logFile }}</span>
          <span v-if="logMissing" class="warn-text">（当天日志不存在）</span>
          <span v-if="hint" class="le-muted">{{ logFile ? ' · ' : '' }}{{ hint }}</span>
        </div>
        <a-table
          :data-source="rows"
          :columns="COLUMNS"
          size="small"
          :pagination="{ pageSize: 20 }"
          row-key="key"
          :locale="{ emptyText }"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.dataIndex === 'keyword'">
              <a-tag v-if="keywordColor" :color="keywordColor(record.line)">{{ record.keyword }}</a-tag>
              <template v-else>{{ record.keyword }}</template>
            </template>
          </template>
        </a-table>
      </a-tab-pane>
      <template #rightExtra>
        <div class="le-extra">
          <slot name="extra"></slot>
          <a-button size="small" :loading="loading" @click="emit('refresh', tab)">
            <ReloadOutlined />刷新
          </a-button>
        </div>
      </template>
    </a-tabs>
  </a-card>
</template>

<script lang="ts" setup>
  import { computed, ref, useSlots, watch } from 'vue';
  import { FileSearchOutlined, HistoryOutlined, ReloadOutlined } from '@ant-design/icons-vue';

  export interface LogEventRow {
    time: string;
    keyword: string;
    line: string;
  }

  export type LogEventsTab = 'records' | 'events';

  const props = withDefaults(
    defineProps<{
      events: LogEventRow[];
      keywords: string[];
      /** 日志标签的名称 */
      title?: string;
      logFile?: string;
      logMissing?: boolean;
      hint?: string;
      keywordsEmptyText?: string;
      emptyText?: string;
      /** 有 records 插槽时显示为第一个标签 */
      recordsTitle?: string;
      recordsCount?: number;
      defaultTab?: LogEventsTab;
      keywordColor?: (line: string) => string;
      loading?: boolean;
    }>(),
    {
      title: '日志',
      logFile: '',
      logMissing: false,
      hint: '',
      keywordsEmptyText: '暂无关键词',
      emptyText: '没有命中关键词的日志',
      recordsTitle: '记录',
      recordsCount: 0,
      defaultTab: 'records',
      keywordColor: undefined,
      loading: false,
    },
  );

  const emit = defineEmits<{ refresh: [tab: LogEventsTab] }>();

  const COLUMNS = [
    { title: '时间', dataIndex: 'time', width: 180 },
    { title: '关键词', dataIndex: 'keyword', width: 200 },
    { title: '日志', dataIndex: 'line', ellipsis: true },
  ];

  const slots = useSlots();
  const hasRecords = computed(() => !!slots.records);
  const tab = ref<LogEventsTab>(hasRecords.value ? props.defaultTab : 'events');
  const kwFilter = ref('');

  const rows = computed(() =>
    props.events
      .map((e, i) => ({ ...e, key: `${i}-${e.time}-${e.keyword}` }))
      .filter((e) => !kwFilter.value || e.keyword === kwFilter.value),
  );

  watch(
    () => props.keywords.join('\n'),
    () => {
      if (kwFilter.value && !props.keywords.includes(kwFilter.value)) kwFilter.value = '';
    },
  );
</script>

<style lang="less" scoped>
  @import '../settings/layout.less';

  .le-tabs :deep(.ant-tabs-nav) {
    margin-bottom: 12px;
  }

  .le-tab {
    display: inline-flex;
    align-items: center;
    gap: 6px;

    :deep(.anticon) {
      margin-right: 0;
    }
  }

  .le-count {
    min-width: 20px;
    padding: 0 6px;
    border-radius: 10px;
    background: rgba(var(--fg-rgb), 0.06);
    color: var(--text-secondary);
    font-size: 12px;
    line-height: 18px;
    text-align: center;
  }

  .le-extra {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .le-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 6px;
    margin-bottom: 8px;
  }

  .le-label {
    margin-right: 4px;
    color: var(--text-secondary);
    font-size: 12px;
  }

  .le-muted {
    color: var(--text-muted);
    font-size: 12px;
  }

  .le-path {
    margin-bottom: 8px;
    color: var(--text-secondary);
    font-size: 12px;
    word-break: break-all;
  }
</style>
