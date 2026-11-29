<template>
  <div class="page sniffer-page">
    <a-card class="theme-card">
      <template #title>
        <div class="hdr">
          <span class="sec-title tint-orange"><RadarChartOutlined />消息嗅探</span>
          <span v-if="realTimeMode" class="live-state">
            <span class="dot" :class="paused ? 'warn' : 'ok'" />
            <template v-if="paused">已暂停{{ pending.length ? ` · 新到 ${pending.length} 条未显示` : '' }}</template>
            <template v-else>实时接收中</template>
          </span>
          <router-link v-if="proxyRules" to="/prepare/proxy" class="rules-link">
            {{ proxyRules }} 条代理规则生效 →
          </router-link>
          <router-link v-else-if="proxyRunning === false" to="/prepare/proxy" class="rules-link">
            代理未运行，去代理与规则启动 →
          </router-link>
          <span class="grow" />
          <div class="hdr-tools">
            <a-switch v-model:checked="realTimeMode" checked-children="实时" un-checked-children="轮询" @change="onModeChange" />
            <a-badge v-if="realTimeMode" :count="liveCount" :overflow-count="999">
              <a-tag color="processing">LIVE</a-tag>
            </a-badge>
            <a-tooltip :title="realTimeMode ? '暂停后新消息先攒着，继续时一起显示' : '打开实时后可暂停'">
              <a-button size="small" :disabled="!realTimeMode" @click="togglePause">
                <CaretRightOutlined v-if="paused" /><PauseOutlined v-else />{{ paused ? '继续' : '暂停' }}
              </a-button>
            </a-tooltip>
            <a-button :loading="loading" size="small" @click="fetchMessages">刷新</a-button>
            <a-tooltip title="导出当前筛选结果（JSON）">
              <a-button size="small" :disabled="!filteredMessages.length" @click="exportJson">
                <DownloadOutlined />导出
              </a-button>
            </a-tooltip>
            <a-tooltip title="只清空本页列表，不影响代理里的记录">
              <a-button size="small" danger @click="clearMessages">清空</a-button>
            </a-tooltip>
          </div>
        </div>
      </template>

      <!-- 筛选：独立一行 -->
      <div class="filter-bar">
        <a-input v-model:value="keyword" allow-clear placeholder="搜索类型 / Flow / 报文内容" class="kw-input">
          <template #prefix><SearchOutlined /></template>
        </a-input>
        <a-select v-model:value="filter.direction" class="w-160" placeholder="方向" allow-clear>
          <a-select-option value="client_to_server">↑ 客户端→服务端</a-select-option>
          <a-select-option value="server_to_client">↓ 服务端→客户端</a-select-option>
        </a-select>
        <a-select v-model:value="filter.type" class="w-200" placeholder="消息类型" allow-clear show-search>
          <a-select-option v-for="t in typeOptions" :key="t" :value="t">
            {{ t }}
          </a-select-option>
        </a-select>
        <a-select v-model:value="filter.flow_id" class="w-160" placeholder="Flow ID" allow-clear>
          <a-select-option v-for="f in activeFlows" :key="f.flow_id" :value="f.flow_id">
            {{ String(f.flow_id).slice(0, 8) }}
          </a-select-option>
        </a-select>
        <label class="switch-label">
          <a-switch v-model:checked="hideHealth" size="small" />隐藏 health / 心跳
        </label>
        <span class="grow" />
        <span class="muted small">显示 {{ filteredMessages.length }} / 共 {{ messages.length }} 条</span>
      </div>

      <a-table
        :data-source="filteredMessages"
        :columns="msgColumns"
        row-key="idx"
        size="small"
        bordered
        class="theme-table"
        :scroll="{ y: 'calc(100vh - 380px)' }"
        :pagination="{ pageSize: 50, size: 'small', showTotal: () => `共 ${filteredMessages.length} 条` }"
        @expand="onExpand"
      >
        <template #emptyText>
          <div class="empty">
            <template v-if="messages.length">没有匹配的消息，调整筛选或关键词{{ hideHealth ? '（已隐藏 health / 心跳）' : '' }}</template>
            <template v-else-if="proxyRunning === false">
              代理未运行，嗅探不到消息。<router-link to="/prepare/proxy">去代理与规则启动 →</router-link>
            </template>
            <template v-else-if="realTimeMode">{{ paused ? '已暂停，点「继续」接收新消息' : '等待实时消息中…' }}</template>
            <template v-else>
              暂无消息，<a-button type="link" size="small" class="inline-link" @click="openLive">打开实时</a-button>开始接收
            </template>
          </div>
        </template>
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'direction'">
            <a-tag :color="isReport(record) ? 'blue' : 'green'" size="small">
              {{ isReport(record) ? '↑ 客户端→服务端' : '↓ 服务端→客户端' }}
            </a-tag>
          </template>
          <template v-if="column.key === 'time'">
            {{ fmtTime(record.time ?? record.timestamp) }}
          </template>
          <template v-if="column.key === 'type'">
            <code class="msg-type">{{ extractType(record) }}</code>
            <a-tooltip v-if="record.matched_rules?.length" :title="`命中规则：${record.matched_rules.join('、')}`">
              <span class="rule-mark">规则 {{ record.matched_rules.length }}</span>
            </a-tooltip>
          </template>
          <template v-if="column.key === 'flow_id'">
            <code class="flow-id">{{ record.flow_id ? String(record.flow_id).slice(0, 8) + '…' : '-' }}</code>
          </template>
          <template v-if="column.key === 'preview'">
            <span class="preview" :title="extractPreview(record)">{{ extractPreview(record) }}</span>
          </template>
          <template v-if="column.key === 'action'">
            <a-space :size="4">
              <a-button size="small" @click="copyRaw(record)">复制</a-button>
              <a-button size="small" @click="sendToInject(record)">注入</a-button>
            </a-space>
          </template>
        </template>
        <template #expandedRowRender="{ record }">
          <pre class="raw-json" v-html="highlightJson(formatContent(record))"></pre>
        </template>
      </a-table>
    </a-card>
  </div>
</template>

<script lang="ts" setup>
  defineOptions({ name: 'MessageSniffer' });
  import { ref, computed, reactive, watch, onMounted, onUnmounted } from 'vue';
  import { message } from 'ant-design-vue';
  import {
    CaretRightOutlined,
    DownloadOutlined,
    PauseOutlined,
    RadarChartOutlined,
    SearchOutlined,
  } from '@ant-design/icons-vue';
  import { useRouter } from 'vue-router';
  import http from '@/api/platform/http';
  import { highlightJson } from '@/utils/jsonHighlight';
  import { copyText } from './components/message/clipboard';
  import { useProxyStatus } from './components/message/useProxyStatus';

  const router = useRouter();

  const messages = ref<any[]>([]);
  const loading = ref(false);
  const realTimeMode = ref(false);
  const liveCount = ref(0);
  const activeFlows = ref<any[]>([]);
  const eventSource = ref<EventSource | null>(null);
  const expandedRows = ref<string[]>([]);
  // 暂停时 SSE 新消息先放这里（最新在前），继续时并回列表
  const paused = ref(false);
  const pending = ref<any[]>([]);
  const MAX_ROWS = 500;

  const { running: proxyRunning, rulesCount: proxyRules } = useProxyStatus();

  let idxCounter = 0;
  let pollTimer: any = null;

  const filter = reactive<any>({
    direction: undefined,
    type: undefined,
    flow_id: undefined,
  });
  const keyword = ref('');

  const HIDE_HEALTH_KEY = 'at-web.sniffer.hideHealth';
  const hideHealth = ref(localStorage.getItem(HIDE_HEALTH_KEY) === '1');
  watch(hideHealth, (v) => localStorage.setItem(HIDE_HEALTH_KEY, v ? '1' : '0'));
  const HEARTBEAT_RE = /health|heartbeat|^ping$|^pong$/i;

  const msgColumns = [
    { title: '时间', key: 'time', width: 160 },
    { title: '方向', key: 'direction', width: 110 },
    { title: 'Flow', key: 'flow_id', width: 100 },
    { title: '类型', key: 'type', width: 200 },
    { title: '内容预览', key: 'preview', ellipsis: true },
    { title: '操作', key: 'action', width: 130, fixed: 'right' },
  ];

  /** 消息类型下拉候选：从嗅探到的所有消息的类型中去重展示（随新消息实时更新） */
  const typeOptions = computed(() => {
    const set = new Set<string>();
    for (const m of messages.value) {
      const t = m.type || extractType(m) || '';
      if (t) set.add(t);
    }
    return [...set].sort();
  });

  /** 关键词搜索用的整行文本（类型 + flow + 报文），按记录缓存 */
  const searchCache = new WeakMap<object, string>();
  function searchText(m: any): string {
    let s = searchCache.get(m);
    if (s === undefined) {
      s = `${extractType(m)} ${m.flow_id ?? ''} ${m.flow_url ?? ''} ${rawText(m)}`.toLowerCase();
      searchCache.set(m, s);
    }
    return s;
  }

  const filteredMessages = computed(() => {
    let list = messages.value;
    if (hideHealth.value) {
      list = list.filter((m) => !HEARTBEAT_RE.test(extractType(m) || ''));
    }
    if (filter.direction) {
      // addon 记录用 direction 字段（client_to_server = 客户端上报 / server_to_client = 下发）
      list = list.filter((m) => m.direction === filter.direction);
    }
    if (filter.type) {
      const kw = filter.type.toLowerCase();
      list = list.filter((m) => {
        const t = (m.type || extractType(m) || '').toLowerCase();
        return t === kw;
      });
    }
    if (filter.flow_id) {
      list = list.filter((m) => String(m.flow_id) === String(filter.flow_id));
    }
    const kw = keyword.value.trim().toLowerCase();
    if (kw) {
      list = list.filter((m) => searchText(m).includes(kw));
    }
    return list;
  });

  function fmtTime(ts: number | string) {
    if (!ts) return '-';
    const d = typeof ts === 'number' ? new Date(ts * 1000) : new Date(ts);
    return d.toLocaleTimeString('zh-CN', { hour12: false }) + '.' + String(d.getMilliseconds()).padStart(3, '0');
  }

  /** 是否 客户端→服务端 上报方向（client_to_server） */
  function isReport(record: any) {
    return record.direction === 'client_to_server';
  }

  function extractType(record: any) {
    if (record.type) return record.type;
    if (record.message_data && record.message_data.type) return record.message_data.type;
    const raw = record.content || record.raw || record.message_data;
    if (raw && typeof raw === 'object') {
      // addon 记录 content 是已解析对象时，直接取 type
      return raw.type || '';
    }
    if (typeof raw === 'string') {
      try {
        const parsed = JSON.parse(raw);
        return parsed.type || '';
      } catch { /* */ }
    }
    return '';
  }

  function rawText(record: any) {
    const raw = record.content || record.raw || record.message_data;
    if (typeof raw === 'object' && raw !== null) return JSON.stringify(raw);
    return String(raw || '');
  }

  function extractPreview(record: any) {
    const s = rawText(record);
    return s.length > 120 ? s.slice(0, 120) + '…' : s;
  }

  function formatContent(record: any) {
    const raw = record.content || record.raw || record.message_data;
    if (typeof raw === 'object' && raw !== null) return JSON.stringify(raw, null, 2);
    if (typeof raw === 'string') {
      try {
        return JSON.stringify(JSON.parse(raw), null, 2);
      } catch { /* */ }
    }
    return String(raw || '');
  }

  function onExpand(expanded: boolean, record: any) {
    const id = String(record.idx);
    if (expanded) {
      if (!expandedRows.value.includes(id)) expandedRows.value.push(id);
    } else {
      expandedRows.value = expandedRows.value.filter((x) => x !== id);
    }
  }

  function copyRaw(record: any) {
    copyText(formatContent(record), '已复制到剪贴板');
  }

  function sendToInject(record: any) {
    // 跳转到注入页面，把消息内容通过 query 传递
    try {
      // raw 是带 type 的完整报文；content 只有正文，注入后类型会丢
      const raw = record.raw || record.content || record.message_data;
      const jsonStr = typeof raw === 'object' ? JSON.stringify(raw) : raw;
      // 存到 sessionStorage 让注入页面读取
      sessionStorage.setItem('_inject_payload', jsonStr);
      if (record.flow_id) {
        sessionStorage.setItem('_inject_flow_id', String(record.flow_id));
      }
      if (record.direction) {
        sessionStorage.setItem('_inject_from_client', record.direction === 'client_to_server' ? '1' : '0');
      }
      message.success('已跳转到注入页面');
      router.push('/message/inject');
    } catch { /* */ }
  }

  /** 导出当前筛选结果（不含页面内部的行号字段） */
  function exportJson() {
    const rows = filteredMessages.value.map((m) => {
      const r = { ...m };
      delete r.idx;
      delete r._key;
      return r;
    });
    const blob = new Blob([JSON.stringify(rows, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const p = (n: number) => String(n).padStart(2, '0');
    const d = new Date();
    const a = document.createElement('a');
    a.href = url;
    a.download = `ws-messages-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    message.success(`已导出 ${rows.length} 条`);
  }

  // ── 轮询模式 ──
  async function fetchMessages() {
    loading.value = true;
    try {
      const { data } = await http.get('/ui/messages', { params: { limit: 200 } });
      if (Array.isArray(data)) {
        messages.value = data.map((m) => ({
          ...m,
          idx: ++idxCounter,
          _key: `msg-${idxCounter}-${Date.now()}`,
        }));
        pending.value = [];
      }
    } catch (e: any) {
      if (!realTimeMode.value) message.error('获取消息失败');
    } finally {
      loading.value = false;
    }
  }

  // ── 实时 SSE 模式 ──
  function connectSSE() {
    const proto = window.location.protocol === 'https:' ? 'https' : 'http';
    const host = window.location.host;
    const url = `${proto}://${host}/api/ui/events`;
    const es = new EventSource(url);
    eventSource.value = es;
    let warned = false;

    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        // 后端透传 addon 失败时发 {error}，不当成消息行
        if (data?.error && !data.direction) {
          if (!warned) message.warning(`实时消息：${data.error}`);
          warned = true;
          return;
        }
        const record = {
          ...data,
          idx: ++idxCounter,
          from_client: data.direction === 'client_to_server',
          time: Date.now() / 1000,
        };
        if (paused.value) {
          pending.value.unshift(record);
          if (pending.value.length > MAX_ROWS) pending.value.length = MAX_ROWS;
          return;
        }
        messages.value.unshift(record);
        if (messages.value.length > MAX_ROWS) messages.value.length = MAX_ROWS;
        liveCount.value = messages.value.length;
      } catch { /* */ }
    };

    es.onerror = () => {
      // EventSource 会自动重连
    };
  }

  function disconnectSSE() {
    if (eventSource.value) {
      eventSource.value.close();
      eventSource.value = null;
    }
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  /** SSE 不可用时的回退轮询；暂停时跳过 */
  function startFallbackPolling() {
    pollTimer = setInterval(() => {
      if (!paused.value) fetchMessages();
    }, 3000);
  }

  // ── 模式切换 ──
  function onModeChange(mode: boolean) {
    disconnectSSE();
    paused.value = false;
    pending.value = [];
    if (mode) {
      // 实时模式：先用 SSE，若不行回退到轮询
      try {
        connectSSE();
        // 5s 后检查 SSE 是否真的连上了
        setTimeout(() => {
          if (realTimeMode.value && eventSource.value?.readyState !== EventSource.OPEN) {
            startFallbackPolling();
            message.warning('SSE 连接失败，已切换到轮询模式');
          }
        }, 5000);
      } catch {
        startFallbackPolling();
      }
    } else {
      fetchMessages();
    }
  }

  function openLive() {
    realTimeMode.value = true;
    onModeChange(true);
  }

  function togglePause() {
    if (!paused.value) {
      paused.value = true;
      return;
    }
    paused.value = false;
    if (pending.value.length) {
      messages.value = [...pending.value, ...messages.value].slice(0, MAX_ROWS);
      pending.value = [];
      liveCount.value = messages.value.length;
    }
  }

  function clearMessages() {
    messages.value = [];
    pending.value = [];
    liveCount.value = 0;
    message.success('已清空');
  }

  async function loadFlows() {
    try {
      const { data } = await http.get('/proxy/flows');
      activeFlows.value = Array.isArray(data) ? data : [];
    } catch { /* 忽略 */ }
  }

  onMounted(() => {
    fetchMessages();
    loadFlows();
  });

  onUnmounted(() => {
    disconnectSSE();
  });
</script>

<style lang="less" scoped>
@import './settings/layout.less';

.page {
  padding: 16px;
}
.hdr {
  display: flex;
  align-items: center;
  gap: 8px 12px;
  flex-wrap: wrap;
}
.hdr-tools {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.grow {
  flex: 1;
}
.muted {
  color: var(--text-muted);
}
.live-state {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 400;
}
.rules-link {
  color: var(--hue-orange-text);
  font-size: 12px;
  font-weight: 400;
  &:hover {
    color: var(--accent);
  }
}
.filter-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  margin-bottom: 12px;
}
.kw-input {
  width: 280px;
}
.w-160 {
  width: 160px;
}
.w-200 {
  width: 200px;
}
.switch-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--text-secondary);
  font-size: 13px;
  cursor: pointer;
}
.empty {
  padding: 24px 0;
  color: var(--text-muted);
}
.inline-link {
  padding: 0 2px !important;
}
.preview {
  font-size: var(--vben-font-size-sm);
  color: var(--text-secondary);
  font-family: 'SF Mono', 'Consolas', monospace;
}
.raw-json {
  background: var(--bg-card-alt);
  color: var(--text-primary);
  padding: 12px;
  border-radius: 6px;
  border: 1px solid var(--border-color);
  font-size: var(--vben-font-size-sm);
  white-space: pre-wrap;
  line-height: 1.6;
  text-align: left;
  max-height: 400px;
  overflow: auto;
  margin: 0;
}
/* JSON 高亮配色（v-html 注入内容需 :deep 命中，与系统色板一致） */
.raw-json :deep(.jv-key) { color: var(--hue-blue-text); }
.raw-json :deep(.jv-string) { color: var(--hue-green-text); }
.raw-json :deep(.jv-number) { color: var(--hue-orange-text); }
.raw-json :deep(.jv-bool) { color: var(--accent); }
.raw-json :deep(.jv-null) { color: var(--text-muted); font-style: italic; }
.msg-type {
  font-size: var(--vben-font-size-sm);
  color: var(--accent);
}
.rule-mark {
  margin-left: 6px;
  padding: 0 6px;
  border-radius: 4px;
  background: rgba(var(--hue-orange-rgb), 0.14);
  color: var(--hue-orange-text);
  font-size: 11px;
  line-height: 18px;
  cursor: help;
}
.flow-id {
  font-size: var(--vben-font-size-sm);
  color: var(--text-muted);
}
</style>
