<template>
  <div class="page inject-page">
    <!-- 状态栏：代理状态 + 生效的 WS 报文规则（注入经代理写入活跃连接） -->
    <div class="status-bar inject-bar">
      <a-tooltip title="代理状态（/proxy/status，每 15 秒刷新）：注入经代理写入活跃 WebSocket 连接">
        <span class="stat">
          <span class="dot" :class="proxyDot" />代理
          <span :class="proxyRunning ? 'on' : 'muted'">{{ proxyText }}</span>
        </span>
      </a-tooltip>
      <span class="stat muted">活跃连接 {{ flows.length }} · 活跃会话 {{ conversations.length }}</span>
      <router-link v-if="proxyRules" to="/prepare/proxy" class="rules-link">
        {{ proxyRules }} 条 WS 报文规则生效 →
      </router-link>
      <router-link v-else-if="proxyRunning === false" to="/prepare/proxy" class="rules-link">
        去代理与规则启动 →
      </router-link>
      <span class="grow" />
      <HelpPopover title="消息注入说明">
        <div class="tips-item">选择消息模板后只需填写模板参数；选中会话的 <code>user_name</code> / <code>conversation_id</code> 自动带入报文。</div>
        <div class="tips-item">「连接ID」留空则广播给所有活跃连接；在右侧「连接」标签点「选用」可指定单个连接。</div>
        <div class="tips-item">消息嗅探页点「注入」会把报文带到这里（自动切到原始报文），确认连接和方向后再注入。</div>
      </HelpPopover>
    </div>

    <a-row :gutter="[16, 16]">
      <!-- 左侧：注入配置 -->
      <a-col :xs="24" :xl="11">
        <a-card class="theme-card">
          <template #title>
            <div class="hdr">
              <span class="sec-title tint-indigo"><EnterOutlined />消息注入</span>
              <a-button :loading="loadingFlows" size="small" @click="loadFlows">刷新连接</a-button>
            </div>
          </template>

          <a-form :label-col="{ style: { width: '110px' } }" label-align="left">
            <!-- 连接ID：说明悬浮在标签上展示 -->
            <a-form-item>
              <template #label>
                <a-tooltip placement="top" :title="connTipText">
                  <span class="param-label">连接ID</span>
                </a-tooltip>
              </template>
              <a-select
                v-model:value="form.flow_id"
                placeholder="留空则广播给所有活跃连接"
                allow-clear
                class="full"
              >
                <a-select-option v-for="f in flows" :key="f.flow_id" :value="f.flow_id">
                  {{ f.flow_id }} · {{ truncateUrl(f.url) }}
                </a-select-option>
              </a-select>
            </a-form-item>

            <!-- 选择会话（自动带出买家信息，命令参数随之精简） -->
            <a-form-item label="选择会话">
              <a-select
                v-model:value="form.conversation_id"
                placeholder="从活跃会话中选择（自动带出 user_name / conversation_id）"
                allow-clear
                class="full"
                :options="conversationOptions"
                @change="onConversationChange"
              />
            </a-form-item>

            <!-- 消息模板 -->
            <a-form-item label="消息模板">
              <a-select
                v-model:value="form.command_type"
                placeholder="选择消息模板（选后按参数生成报文）"
                class="full"
                @change="onCommandChange"
              >
                <a-select-option v-for="c in commands" :key="c.type" :value="c.type">
                  {{ c.name || c.type }}
                  <span class="muted opt-desc">{{ c.desc }}</span>
                </a-select-option>
              </a-select>
            </a-form-item>

            <!-- 已选会话信息（只读展示，注入时自动带入报文） -->
            <template v-if="currentConversation">
              <a-divider class="sub-divider">会话信息（自动带入报文）</a-divider>
              <a-descriptions size="small" bordered :column="1" class="conv-info">
                <a-descriptions-item label="user_name">
                  <a-typography-text copyable :content="currentConversation.user_name">
                    {{ currentConversation.user_name || '-' }}
                  </a-typography-text>
                </a-descriptions-item>
                <a-descriptions-item label="nick_name">
                  {{ currentConversation.nick_name || '-' }}
                </a-descriptions-item>
                <a-descriptions-item label="conversation_id">
                  <a-typography-text copyable :content="currentConversation.conversation_id">
                    {{ currentConversation.conversation_id || '-' }}
                  </a-typography-text>
                </a-descriptions-item>
                <a-descriptions-item label="platform">
                  <span class="pf-dot" :class="`pf-${currentConversation.platform}`">
                    {{ platformName(currentConversation.platform) }}
                  </span>
                </a-descriptions-item>
              </a-descriptions>
            </template>

            <!-- 消息参数（精简：会话字段 / 自动生成的 id 已由后端处理，只渲染需手填项） -->
            <template v-if="quickParams.length">
              <a-divider class="sub-divider">消息参数</a-divider>
              <a-form-item v-for="key in quickParams" :key="key">
                <template #label>
                  <a-tooltip :title="`报文字段：${key}`" placement="top">
                    <span class="param-label">{{ currentCommand?.params?.[key] || key }}</span>
                  </a-tooltip>
                </template>
                <a-textarea v-if="key === 'text'" v-model:value="commandParams[key]" :rows="3" />
                <a-input v-else v-model:value="commandParams[key]" :style="{ width: paramWidth(key) }" />
              </a-form-item>
            </template>

            <!-- 方向 -->
            <a-divider class="sub-divider">注入方向</a-divider>
            <a-form-item label="方向">
              <a-radio-group v-model:value="form.from_client">
                <a-radio :value="true">模拟买家发（client→server）</a-radio>
                <a-radio :value="false">模拟服务端回（server→client）</a-radio>
              </a-radio-group>
            </a-form-item>

            <!-- 同步 / 异步 -->
            <a-form-item label="模式">
              <a-radio-group v-model:value="form.wait">
                <a-radio :value="true">同步等待（确认注入完成）</a-radio>
                <a-radio :value="false">异步（fire-and-forget，压测用）</a-radio>
              </a-radio-group>
            </a-form-item>

            <!-- 自定义报文（仅 raw_message 时展开，不常驻大编辑器） -->
            <template v-if="form.command_type === 'raw_message'">
              <a-divider class="sub-divider">原始报文（JSON）</a-divider>
              <a-form-item label=" " :colon="false">
                <a-textarea
                  v-model:value="form.content_json"
                  :rows="8"
                  placeholder="{&#10;  &quot;type&quot;: &quot;...&quot;,&#10;  &quot;data&quot;: {}&#10;}"
                  class="json-editor"
                  @keydown.tab.prevent="insertTab"
                />
              </a-form-item>
            </template>

            <a-form-item label=" " :colon="false">
              <a-space wrap>
                <a-button type="primary" :loading="injecting" :disabled="!canInject" @click="doInject">
                  <CaretRightOutlined />注入
                </a-button>
                <a-button :disabled="!canInject" :loading="previewing" @click="previewJson">预览 JSON 报文</a-button>
                <a-button v-if="form.command_type === 'raw_message'" @click="formatJson">
                  <FormatPainterOutlined />格式化
                </a-button>
              </a-space>
            </a-form-item>
          </a-form>

          <pre v-if="injectResult" class="json">{{ injectResult }}</pre>
        </a-card>

        <!-- 报文预览（模板 + 当前参数/会话构造结果，不下发） -->
        <a-modal v-model:open="previewOpen" title="报文预览" width="640px" :footer="null" centered>
          <a-alert
            type="info"
            show-icon
            class="preview-alert"
            message="按当前模板与参数构造的完整报文。request_id / task_id / record_id 每次生成都是新 UUID，实际下发时会重新生成。"
          />
          <pre class="json preview-modal-json" v-html="highlightJson(previewData)"></pre>
        </a-modal>
      </a-col>

      <!-- 右侧：会话 / 连接 / 消息流 三个标签，记住上次选中 -->
      <a-col :xs="24" :xl="13">
        <a-card class="theme-card side-card">
          <a-tabs v-model:activeKey="sideTab" size="small" class="side-tabs">
            <template #rightExtra>
              <a-button
                v-if="sideTab === 'conv'"
                :loading="loadingConversations"
                size="small"
                @click="loadActiveConversations"
              >
                刷新会话
              </a-button>
            </template>

            <a-tab-pane key="conv">
              <template #tab>
                <span class="tab-label"><TeamOutlined />会话<span class="tab-count">{{ conversations.length }}</span></span>
              </template>
              <a-table
                :data-source="conversations"
                :columns="conversationColumns"
                :row-key="convRowKey"
                :pagination="false"
                size="small"
                class="theme-table"
                :scroll="{ y: 'calc(100vh - 400px)' }"
                :locale="{ emptyText: '暂无活跃会话（先让买家发一条消息再刷新）' }"
              >
                <template #bodyCell="{ column, record }">
                  <template v-if="column.key === 'platform'">
                    <span class="pf-dot" :class="`pf-${record.platform}`">{{ platformName(record.platform) }}</span>
                  </template>
                  <template v-if="column.key === 'conversation_id'">
                    <a-tag v-if="!record.conversation_id" color="warning">待补充</a-tag>
                    <span v-else class="muted">{{ record.conversation_id }}</span>
                  </template>
                  <template v-if="column.key === 'action'">
                    <a-button
                      size="small"
                      type="link"
                      :disabled="!record.conversation_id"
                      @click="selectConversation(record)"
                    >
                      选用
                    </a-button>
                  </template>
                </template>
              </a-table>
            </a-tab-pane>

            <a-tab-pane key="flows">
              <template #tab>
                <span class="tab-label"><ApiOutlined />连接<span class="tab-count">{{ flows.length }}</span></span>
              </template>
              <a-table
                :data-source="flows"
                :columns="flowColumns"
                row-key="flow_id"
                :pagination="false"
                size="small"
                class="theme-table"
                :scroll="{ y: 'calc(100vh - 400px)' }"
                :locale="{ emptyText: '暂无活跃连接（先启动代理，再点左侧「刷新连接」）' }"
              >
                <template #bodyCell="{ column, record }">
                  <template v-if="column.key === 'url'">
                    <span>{{ record.url || '-' }}</span>
                  </template>
                  <template v-if="column.key === 'action'">
                    <a-button size="small" type="primary" @click="selectFlow(record)">选用</a-button>
                  </template>
                </template>
              </a-table>
            </a-tab-pane>

            <a-tab-pane key="msgs">
              <template #tab>
                <span class="tab-label"><SwapOutlined />消息流</span>
              </template>
              <MessageFlowCard
                bare
                :messages="flowMsgs"
                :loading="loadingMessages"
                height="calc(100vh - 420px)"
                empty-text="暂无匹配消息（每 3 秒自动刷新）"
                @refresh="loadMessages"
              />
            </a-tab-pane>
          </a-tabs>
        </a-card>
      </a-col>
    </a-row>
  </div>
</template>

<script lang="ts" setup>
  defineOptions({ name: 'MessageInject' });
  import { ref, reactive, computed, watch, h, onMounted, onBeforeUnmount } from 'vue';
  import { message } from 'ant-design-vue';
  import {
    ApiOutlined,
    CaretRightOutlined,
    EnterOutlined,
    ExclamationCircleOutlined,
    FormatPainterOutlined,
    SwapOutlined,
    TeamOutlined,
  } from '@ant-design/icons-vue';
  import http from '@/api/platform/http';
  import { highlightJson } from '@/utils/jsonHighlight';
  import { platformName } from './settings/common';
  import HelpPopover from './components/HelpPopover.vue';
  import MessageFlowCard from './components/message/MessageFlowCard.vue';
  import type { FlowMsg } from './components/message/MessageFlowCard.vue';
  import { useProxyStatus } from './components/message/useProxyStatus';

  const flows = ref<any[]>([]);
  const conversations = ref<any[]>([]);
  const commands = ref<any[]>([]);
  const loadingFlows = ref(false);
  const loadingConversations = ref(false);
  const injecting = ref(false);
  const injectResult = ref('');
  // 报文预览弹窗（后端 dry_run 组装 / raw_message 本地解析）
  const previewOpen = ref(false);
  const previewData = ref<unknown>(null);
  const previewing = ref(false);
  const connTipText =
    '注入经代理写入选中的活跃 WebSocket 连接（演示环境为模拟连接）；留空则广播给所有活跃连接。';

  // ── 代理状态 + 生效的 WS 报文规则数 ──
  const { running: proxyRunning, rulesCount: proxyRules } = useProxyStatus();
  const proxyDot = computed(() => (proxyRunning.value === null ? '' : proxyRunning.value ? 'ok' : 'bad'));
  const proxyText = computed(() =>
    proxyRunning.value === null ? '状态未知' : proxyRunning.value ? '运行中' : '未运行',
  );

  // ── 右栏标签：会话 / 连接 / 消息流，记住上次选中 ──
  const SIDE_TAB_KEY = 'at-web.inject.sideTab';
  const SIDE_TABS = ['conv', 'flows', 'msgs'];
  const savedSideTab = localStorage.getItem(SIDE_TAB_KEY) || '';
  const sideTab = ref(SIDE_TABS.includes(savedSideTab) ? savedSideTab : 'msgs');
  watch(sideTab, (v) => localStorage.setItem(SIDE_TAB_KEY, v));

  // 双向消息帧（client→server 上报 / server→client 下发），轮询刷新
  const messages = ref<any[]>([]);
  const loadingMessages = ref(false);
  let reportedTimer: number | null = null;

  /** 消息流行：帧自带递增 seq 作 key，新消息插到顶部时已展开的行不会错位 */
  const flowMsgs = computed<FlowMsg[]>(() =>
    messages.value.map((m: any) => ({
      key: m.seq ?? m.idx,
      time: fmtMsgTime(m.time ?? m.timestamp),
      up: m.direction === 'client_to_server',
      type: m.type || msgType(m.content),
      meta: msgMeta(m),
      content: normalizeContent(m.raw ?? m.content),
    })),
  );

  const form = reactive<any>({
    flow_id: undefined,
    conversation_id: undefined,
    command_type: undefined,
    from_client: false,
    wait: true,
    content_json: '',
  });

  const commandParams = reactive<Record<string, string>>({});
  const currentCommand = computed(() => commands.value.find((c) => c.type === form.command_type));

  // 活跃 WebSocket 连接列：字段完整换行展示（不截断），列宽自适应，避免横向滚动条
  const wrapCell = () => ({ style: { whiteSpace: 'normal', wordBreak: 'break-all' } });
  const flowColumns = [
    { title: 'Flow ID', dataIndex: 'flow_id', key: 'flow_id', minWidth: 140, customCell: wrapCell },
    { title: 'URL', key: 'url', minWidth: 200, customCell: wrapCell },
    { title: '', key: 'action', width: 70 },
  ];

  const conversationColumns = [
    { title: '昵称', dataIndex: 'nick_name', key: 'nick_name', width: 120, ellipsis: true },
    { title: '平台', key: 'platform', width: 90 },
    { title: '会话 ID', key: 'conversation_id', ellipsis: true },
    { title: '', key: 'action', width: 60 },
  ];

  /** 表格行键：无 conversation_id 的条目退化为 user_name（后端按 user_name 聚合，唯一） */
  const convRowKey = (record: any) => record.conversation_id || `pending-${record.user_name}`;

  // 下拉只含已有 conversation_id 的条目；空 ID 条目仅列表展示（标"待补充"），不可选用
  const conversationOptions = computed(() =>
    conversations.value
      .filter((c) => c.conversation_id)
      .map((c) => ({
        label: `${c.nick_name}（${platformName(c.platform)}）`,
        value: c.conversation_id,
      })),
  );

  function truncateUrl(url: string) {
    return url && url.length > 60 ? url.slice(0, 60) + '…' : url || '-';
  }

  function formatJson() {
    try {
      form.content_json = JSON.stringify(JSON.parse(form.content_json), null, 2);
    } catch {
      message.warning('JSON 格式有误，无法格式化');
    }
  }

  function insertTab(e: KeyboardEvent) {
    const ta = e.target as HTMLTextAreaElement;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    form.content_json = form.content_json.substring(0, start) + '  ' + form.content_json.substring(end);
    setTimeout(() => ta.setSelectionRange(start + 2, start + 2));
  }

  function onCommandChange() {
    const cmd = currentCommand.value;
    if (!cmd) return;
    // 清空参数
    Object.keys(commandParams).forEach((k) => delete commandParams[k]);
    // 设置方向
    if (cmd.from_client !== undefined) form.from_client = cmd.from_client;
    // raw_message 类型没有参数
    if (cmd.type === 'raw_message') return;
    // 初始化需手填参数字段，从 defaults 预填值
    quickParams.value.forEach((k) => {
      commandParams[k] = cmd.defaults?.[k] || '';
    });
  }

  function selectFlow(record: any) {
    form.flow_id = record.flow_id;
    message.success(`已选用连接: ${record.flow_id}`);
  }

  function selectConversation(record: any) {
    form.conversation_id = record.conversation_id;
    injectResult.value = '';
    message.success(`已选用会话: ${record.nick_name}（user_name / conversation_id 将自动带入报文）`);
  }

  function onConversationChange() {
    injectResult.value = '';
  }

  /** 当前选中会话的完整对象 */
  const currentConversation = computed(() =>
    conversations.value.find((c) => c.conversation_id === form.conversation_id),
  );

  /** 后端自动生成/自动填写的参数，不渲染输入框 */
  const QUICK_AUTO_PARAMS = ['user_name', 'nick_name', 'conversation_id', 'request_id', 'record_id', 'timestamp'];

  /** 需要手填的消息参数（排除会话字段与后端自动生成的 id） */
  const quickParams = computed(() => {
    const cmd = currentCommand.value;
    if (!cmd || !cmd.params) return [];
    return Object.keys(cmd.params).filter((k) => !QUICK_AUTO_PARAMS.includes(k));
  });

  /** 短值参数（枚举 / 数字 / 单号）用窄控件，避免整行空白 */
  const NARROW_PARAMS = new Set(['query_scope', 'max_orders', 'timeout_seconds']);
  const MEDIUM_PARAMS = new Set(['order_id', 'task_id', 'request_id']);

  function paramWidth(key: string): string {
    if (NARROW_PARAMS.has(key)) return '160px';
    if (MEDIUM_PARAMS.has(key)) return '280px';
    return '100%';
  }

  /** 需要选中会话的命令（与后端 _CMD_NEEDS_CONVERSATION 一致） */
  const QUICK_NEEDS_CONVERSATION = ['reply_message', 'transfer_message', 'order_fetch'];

  /** 是否满足注入前置条件 */
  const canInject = computed(() => {
    // raw_message：编辑器中有内容即可，JSON 格式在预览 / 注入时校验并提示
    if (form.command_type === 'raw_message') return !!form.content_json.trim();
    const cmd = currentCommand.value;
    if (!cmd) return false;
    if (QUICK_NEEDS_CONVERSATION.includes(cmd.type) && !currentConversation.value) return false;
    if (cmd.type === 'reply_message' && !(commandParams.text || '').trim()) return false;
    return true;
  });

  /** 组装 quick-inject 请求体：会话字段由后端按 conversation_id 自动带入，params 只含手填项 */
  function buildQuickInjectPayload(dryRun: boolean) {
    const cmd = currentCommand.value;
    if (!cmd) return null;
    const conv = currentConversation.value;
    const params: Record<string, string> = {};
    for (const key of quickParams.value) {
      if (commandParams[key]) params[key] = commandParams[key];
    }
    return {
      command_type: cmd.type,
      user_name: conv?.user_name || '',
      nick_name: conv?.nick_name || '',
      conversation_id: conv?.conversation_id || '',
      platform: conv?.platform || '',
      params,
      flow_id: form.flow_id || conv?.flow_id,
      from_client: form.from_client,
      wait: form.wait,
      dry_run: dryRun,
    };
  }

  async function loadActiveConversations() {
    loadingConversations.value = true;
    try {
      const { data } = await http.get('/ui/active-conversations');
      // 保留 conversation_id 为空的条目（列表标"待补充"，不可选用）
      conversations.value = Array.isArray(data) ? data : [];
      if (!conversations.value.length) {
        // toast 用 info 蓝感叹号 + 蓝字
        message.open({
          content: h('span', { style: { color: 'var(--vben-info)' } }, '暂无活跃会话，先让买家发一条消息再刷新'),
          icon: h(ExclamationCircleOutlined, { style: { color: 'var(--vben-info)' } }),
          duration: 3,
        });
      }
    } catch (e: any) {
      message.error(e.response?.data?.error || '获取会话列表失败');
    } finally {
      loadingConversations.value = false;
    }
  }

  async function loadMessages() {
    loadingMessages.value = true;
    try {
      // 服务端直接排除 health（exclude 参数），返回最近 60 条非 health 帧
      const { data } = await http.get('/ui/messages', {
        params: { limit: 60, exclude: 'health' },
      });
      const all = Array.isArray(data) ? data : [];
      // 保留双向，最新在前
      messages.value = all.slice().reverse();
    } catch {
      /* 消息拉取失败不阻塞 */
    } finally {
      loadingMessages.value = false;
    }
  }

  /** content 归一：字符串形态 JSON → 对象（无法解析则保持字符串，高亮渲染兜底） */
  function normalizeContent(content: any): any {
    if (content && typeof content === 'object') return content;
    const s = String(content ?? '').trim();
    if (s) {
      try {
        return JSON.parse(s);
      } catch {
        /* 非 JSON 原文 */
      }
    }
    return content;
  }

  function fmtMsgTime(ts: number) {
    if (!ts) return '-';
    return new Date(ts * 1000).toLocaleTimeString('zh-CN', { hour12: false });
  }

  function msgType(content: any) {
    if (!content || typeof content !== 'object') return 'raw';
    return content.type || 'unknown';
  }

  /** 行尾附注：平台 · 用户 · 连接 */
  function msgMeta(m: any) {
    return [m.channel ? platformName(m.channel) : '', m.user_name, m.flow_id ? `连接 ${m.flow_id}` : '']
      .filter(Boolean)
      .join(' · ');
  }

  async function loadFlows() {
    loadingFlows.value = true;
    try {
      const { data } = await http.get('/proxy/flows');
      flows.value = Array.isArray(data) ? data : [];
      // 嗅探页带来的 flow_id 是字符串，对上已有连接时换成列表里的原值，下拉才能显示
      if (typeof form.flow_id === 'string') {
        const hit = flows.value.find((f: any) => String(f.flow_id) === form.flow_id);
        if (hit) form.flow_id = hit.flow_id;
      }
    } catch {
      message.error('获取连接列表失败');
    } finally {
      loadingFlows.value = false;
    }
  }

  async function loadCommands() {
    try {
      const { data } = await http.get('/ui/inject-commands');
      commands.value = Array.isArray(data) ? data : [];
      // 默认选中一个模板命令（reply_message 优先），加载后即可直接注入
      if (!form.command_type && commands.value.length) {
        const preferred =
          commands.value.find((c: any) => c.type === 'reply_message') ||
          commands.value.find((c: any) => c.type !== 'raw_message');
        if (preferred) {
          form.command_type = preferred.type;
          onCommandChange();
        }
      }
    } catch { /* 忽略 */ }
  }

  /** 预览：模板命令走后端 dry_run 组装；raw_message 直接解析本地输入 —— 结果均弹窗展示 */
  async function previewJson() {
    if (form.command_type === 'raw_message') {
      try {
        previewData.value = JSON.parse(form.content_json.trim());
      } catch {
        message.error('报文 JSON 格式错误，请检查');
        return;
      }
      previewOpen.value = true;
      return;
    }
    const payload = buildQuickInjectPayload(true);
    if (!payload) {
      message.warning('请先选择消息模板');
      return;
    }
    previewing.value = true;
    try {
      const { data } = await http.post('/ui/quick-inject', payload, { timeout: 10000 });
      previewData.value = data.message;
      previewOpen.value = true;
    } catch (e: any) {
      message.error(e.response?.data?.error || '预览失败');
    } finally {
      previewing.value = false;
    }
  }

  /** 注入：模板命令走 quick-inject（后端组装报文）；raw_message 走通用 inject */
  async function doInject() {
    injecting.value = true;
    injectResult.value = '';
    try {
      if (form.command_type === 'raw_message') {
        let content: any;
        try {
          content = JSON.parse(form.content_json.trim());
        } catch {
          message.error('JSON 格式错误，请检查');
          return;
        }
        const payload: any = {
          content,
          from_client: form.from_client,
          wait: form.wait,
        };
        if (form.flow_id) payload.flow_id = form.flow_id;
        const { data } = await http.post('/ui/inject', payload, { timeout: form.wait ? 45000 : 10000 });
        injectResult.value = JSON.stringify(data, null, 2);
        if (data.error) {
          message.error(data.error);
        } else {
          message.success(`已注入到 ${data.injected_to ?? 0} 个连接`);
        }
        loadMessages();
        return;
      }

      const payload = buildQuickInjectPayload(false);
      if (!payload) {
        message.warning('请先选择消息模板');
        return;
      }
      const { data } = await http.post('/ui/quick-inject', payload, { timeout: form.wait ? 45000 : 10000 });
      injectResult.value = JSON.stringify(data, null, 2);
      if (data.error) {
        message.error(data.error);
      } else {
        const label = currentCommand.value?.name || form.command_type;
        message.success(`已注入「${label}」到 ${data.injected_to ?? data.result?.injected_to ?? 0} 个连接`);
      }
      // 注入成功/失败都刷新消息流，便于立即观察回执 / 下发
      loadMessages();
    } catch (e: any) {
      const body = e.response?.data || { error: String(e) };
      injectResult.value = JSON.stringify(body, null, 2);
      message.error(body.error || '注入失败');
    } finally {
      injecting.value = false;
    }
  }

  /** 消息嗅探页「注入」带过来的报文：切到原始报文并填入，读完即清 */
  function takeSnifferPayload() {
    const raw = sessionStorage.getItem('_inject_payload');
    if (!raw) return;
    const flowId = sessionStorage.getItem('_inject_flow_id');
    const fromClient = sessionStorage.getItem('_inject_from_client');
    ['_inject_payload', '_inject_flow_id', '_inject_from_client'].forEach((k) => sessionStorage.removeItem(k));
    let text = raw;
    try {
      text = JSON.stringify(JSON.parse(raw), null, 2);
    } catch {
      /* 不是 JSON 就原样填入 */
    }
    form.command_type = 'raw_message';
    form.content_json = text;
    if (flowId) form.flow_id = flowId;
    if (fromClient !== null) form.from_client = fromClient === '1';
    message.info('已带入嗅探到的报文，确认连接和方向后再注入');
  }

  onMounted(() => {
    takeSnifferPayload();
    loadFlows();
    loadCommands();
    loadActiveConversations();
    loadMessages();
    // 每 3 秒轮询一次双向消息，注入后无需手动刷新即可看到回执/下发
    reportedTimer = window.setInterval(loadMessages, 3000);
  });

  onBeforeUnmount(() => {
    if (reportedTimer) window.clearInterval(reportedTimer);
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
  justify-content: space-between;
}
.muted {
  color: var(--text-muted);
}
.on {
  color: var(--hue-green-text);
  font-weight: 600;
}
.rules-link {
  color: var(--hue-orange-text);
  font-size: 12px;
  &:hover {
    color: var(--accent);
  }
}
.full {
  width: 100%;
}
.opt-desc {
  margin-left: 8px;
  font-size: 12px;
}
.sub-divider {
  margin: 4px 0;
  font-size: 13px;
}
.preview-alert {
  margin-bottom: 10px;
}
.json {
  background: var(--bg-card-alt);
  color: var(--text-primary);
  padding: 12px;
  border-radius: 6px;
  border: 1px solid var(--border-color);
  max-height: 360px;
  overflow: auto;
  font-size: var(--vben-font-size-sm);
  white-space: pre-wrap;
  word-break: break-all;
  margin: 12px 0 0 0;
  line-height: 1.6;
}
.json-editor {
  font-family: 'SF Mono', 'Fira Code', 'Consolas', monospace;
  font-size: var(--vben-font-size-base);
  line-height: 1.5;
  background: var(--bg-card);
  color: var(--text-primary);
  border: 1px solid var(--border-color);
}
/* 预览弹窗内容区：加高以展示大部分 JSON 报文 */
.preview-modal-json {
  max-height: 60vh;
}
/* JSON 高亮配色（v-html 注入内容需 :deep 命中，系统色板） */
.json :deep(.jv-key) { color: var(--hue-blue-text); }
.json :deep(.jv-string) { color: var(--hue-green-text); }
.json :deep(.jv-number) { color: var(--hue-orange-text); }
.json :deep(.jv-bool) { color: var(--accent); }
.json :deep(.jv-null) { color: var(--text-muted); font-style: italic; }
.conv-info {
  margin-bottom: 12px;
  font-size: 13px;
}
.conv-info :deep(.ant-descriptions-item-label) {
  width: 140px;
  background: var(--card);
}

/* ── 参数 label：悬停提示，虚线下划线提示可交互 ── */
.param-label {
  cursor: help;
  color: var(--text-primary);
  font-weight: 700;
  border-bottom: 1px dashed rgba(var(--hue-blue-rgb), 0.3);
}

/* ── 右栏标签 ── */
.side-tabs :deep(.ant-tabs-nav) {
  margin-bottom: 8px;
}
.tab-label {
  display: inline-flex;
  align-items: center;
}
.tab-count {
  min-width: 18px;
  margin-left: 6px;
  padding: 0 6px;
  border-radius: 9px;
  background: rgba(var(--fg-rgb), 0.06);
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 18px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
</style>
