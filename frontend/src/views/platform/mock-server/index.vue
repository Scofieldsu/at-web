<template>
  <div class="page mock-page">
    <!-- 状态栏：Mock 服务（唯一启停入口）+ 服务地址 -->
    <div class="status-bar mock-bar">
      <a-tooltip :title="mockWsUrl">
        <span class="stat">
          <span class="dot" :class="{ ok: status.running }" />Mock
          <span :class="status.running ? 'on' : 'muted'">{{ status.running ? '运行中' : '已停止' }}</span>
          <span class="muted">· {{ connCount }} 连接</span>
        </span>
      </a-tooltip>
      <a-button
        v-if="!status.running"
        size="small"
        type="primary"
        :loading="actingMock"
        @click="actMock('start')"
      >
        启动 Mock
      </a-button>
      <a-button v-else size="small" danger :loading="actingMock" @click="actMock('stop')">停止 Mock</a-button>
      <a-divider type="vertical" />
      <span class="stat muted">
        服务地址
        <a-typography-text copyable :content="mockWsUrl" class="mono small">{{ mockWsUrl }}</a-typography-text>
      </span>
      <span class="grow" />
      <HelpPopover title="Mock Server 说明">
        <div class="tips-item">演示模式：Mock 服务运行期间周期性模拟客户端连接与消息帧，未运行时下发只记录到消息流。</div>
        <div class="tips-item">「连接ID」选全部连接时广播；选用某个连接只发给它，并按收发记录自动带出对应会话。</div>
        <div class="tips-item">选择会话后，<code>user_name</code> / <code>conversation_id</code> 自动写入下发报文。</div>
      </HelpPopover>
    </div>

    <a-row :gutter="[16, 16]">
      <!-- 左列：下发消息 -->
      <a-col :xs="24" :xl="12">
        <a-card class="theme-card">
          <template #title>
            <div class="hdr">
              <span class="sec-title tint-orange"><DownCircleOutlined />下发消息</span>
              <span v-if="!status.running" class="warn-text small">Mock 未运行，先在上方启动</span>
            </div>
          </template>

          <a-form label-align="left" :label-col="{ style: { width: '110px' } }">
            <a-form-item label="发送模式">
              <a-radio-group v-model:value="mode">
                <a-radio value="template">模板模式</a-radio>
                <a-radio value="raw">原始报文</a-radio>
              </a-radio-group>
            </a-form-item>

            <a-form-item label="连接ID">
              <a-select v-model:value="target" :options="targetOptions" class="full" @change="onTargetChange" />
            </a-form-item>

            <template v-if="mode === 'template'">
              <a-form-item label="选择会话">
                <a-select
                  v-model:value="sessionKey"
                  :options="sessionOptions"
                  allow-clear
                  placeholder="从最近收发记录选择（自动带出 user_name / conversation_id）"
                  class="full"
                  @change="onSessionChange"
                />
              </a-form-item>

              <!-- 会话信息（选中后只读展示，并自动带入报文参数） -->
              <a-form-item v-if="currentSession" label="会话信息">
                <a-descriptions size="small" bordered :column="1" class="mock-conv-info">
                  <a-descriptions-item label="user_name">
                    <a-typography-text copyable :content="currentSession.user_name">
                      {{ currentSession.user_name }}
                    </a-typography-text>
                  </a-descriptions-item>
                  <a-descriptions-item label="nick_name">
                    {{ currentSession.nick_name || '-' }}
                  </a-descriptions-item>
                  <a-descriptions-item label="conversation_id">
                    <a-typography-text copyable :content="currentSession.conversation_id || ''">
                      {{ currentSession.conversation_id || '-' }}
                    </a-typography-text>
                  </a-descriptions-item>
                </a-descriptions>
              </a-form-item>

              <a-form-item label="消息模板">
                <a-select
                  v-model:value="templateKey"
                  :options="templateOptions"
                  placeholder="请选择模板"
                  class="full"
                  @change="onTemplateChange"
                />
              </a-form-item>

              <template v-if="currentVisibleParams.length">
                <a-divider class="sub-divider">消息参数</a-divider>
                <!-- 字段 label 在输入框左侧，统一英文 key；中文说明悬浮展示 -->
                <div v-for="p in currentVisibleParams" :key="p.key" class="mock-param-row">
                  <a-tooltip :title="p.label || p.key" placement="top">
                    <span class="mock-param-label">{{ p.key }}</span>
                  </a-tooltip>
                  <a-auto-complete
                    v-if="isImageUrlField(p.key)"
                    v-model:value="params[p.key]"
                    :options="imageUrlOptions"
                    :filter-option="filterUrl"
                    placeholder="从预置图片链接中选择，或直接输入其他链接"
                    allow-clear
                    class="mock-param-input"
                  />
                  <a-textarea
                    v-else-if="TEXTAREA_PARAMS.includes(p.key)"
                    v-model:value="params[p.key]"
                    :rows="3"
                    :placeholder="p.label || p.key"
                    class="mock-param-input"
                  />
                  <a-input v-else v-model:value="params[p.key]" :placeholder="p.key" class="mock-param-input" />
                </div>
              </template>
            </template>

            <a-form-item v-else label="完整报文 JSON">
              <a-textarea
                v-model:value="rawMessage"
                :rows="8"
                class="raw-editor"
                placeholder='{"type":"reply-message","request_id":"...","task_id":"...","priority":2,"data":{...}}'
              />
            </a-form-item>

            <a-form-item label=" " :colon="false" class="actions-item">
              <a-space>
                <a-button type="primary" :loading="sending" @click="send">发送</a-button>
                <a-button :loading="previewing" @click="openPreview">预览 JSON 报文</a-button>
              </a-space>
            </a-form-item>
          </a-form>
        </a-card>

        <!-- 报文预览（模板 + 当前参数构造结果，不下发） -->
        <a-modal v-model:open="previewOpen" title="报文预览" width="640px" :footer="null" centered>
          <div class="preview-hint">
            按当前模板与参数构造的完整报文。<code>request_id</code> / <code>task_id</code> /
            <code>record_id</code> 每次生成都是新 UUID，实际下发时会重新生成。
          </div>
          <pre class="preview-json" v-html="highlightJson(previewText)"></pre>
        </a-modal>
      </a-col>

      <!-- 右列：活跃 WebSocket 连接 + 消息流 -->
      <a-col :xs="24" :xl="12">
        <!-- 活跃 WebSocket 连接（「选用」即设为下发目标） -->
        <a-card class="theme-card">
          <template #title>
            <div class="hdr">
              <span class="sec-title tint-blue"><ApiOutlined />活跃 WebSocket 连接</span>
              <div class="hdr-tools">
                <span class="muted small">{{ connCount }} 个</span>
                <a-button size="small" :loading="loadingStatus" @click="loadStatus()">刷新</a-button>
              </div>
            </div>
          </template>
          <a-table
            :data-source="status.rpa_connections || []"
            :columns="connColumns"
            row-key="cid"
            :pagination="false"
            :scroll="{ y: 200 }"
            size="small"
            class="theme-table"
            :locale="{ emptyText: '暂无活跃连接（先启动 Mock 服务，演示连接会周期性接入）' }"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'channel'">
                <span class="pf-dot" :class="`pf-${record.channel}`">{{ platformName(record.channel || '') }}</span>
              </template>
              <template v-if="column.key === 'action'">
                <a-button size="small" type="link" @click="selectTarget(record)">选用</a-button>
              </template>
            </template>
          </a-table>
        </a-card>

        <MessageFlowCard
          class="flow-card"
          :messages="flowMsgs"
          height="calc(100vh - 520px)"
          empty-text="暂无消息（Mock 服务运行后自动产生，每 2s 轮询）"
          @refresh="refreshFlow"
        />
      </a-col>
    </a-row>
  </div>
</template>

<script lang="ts" setup>
  defineOptions({ name: 'MockServer' });
  import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
  import { Modal, message } from 'ant-design-vue';
  import { ApiOutlined, DownCircleOutlined } from '@ant-design/icons-vue';

  import {
    getMockLogs,
    getMockStatus,
    getMockTemplates,
    getImageUrls,
    getServerInfo,
    sendMockMessage,
    previewMockMessage,
    startMock,
    stopMock,
  } from '@/api/platform/mock-server';
  import type { MessageTemplate, MockLogItem, MockStatus } from '@/api/platform/mock-server';
  import { highlightJson } from '@/utils/jsonHighlight';
  import { platformName } from '../settings/common';
  import HelpPopover from '../components/HelpPopover.vue';
  import MessageFlowCard from '../components/message/MessageFlowCard.vue';
  import type { FlowMsg } from '../components/message/MessageFlowCard.vue';

  /** 会话字段 / 自动生成的 id 由「选择会话」或后端带入，不渲染输入框 */
  const AUTO_PARAM_KEYS = ['user_name', 'nick_name', 'conversation_id', 'request_id', 'task_id', 'record_id', 'timestamp'];
  /** 长文本参数用多行输入 */
  const TEXTAREA_PARAMS = ['text', 'content', 'order_text'];

  const status = ref<MockStatus>({ running: false });
  const connCount = computed(() => (status.value.rpa_connections || []).length);

  const logs = ref<MockLogItem[]>([]);
  const templates = ref<MessageTemplate[]>([]);
  const imageUrls = ref<string[]>([]);
  const serverInfo = ref<{ ip: string; port: number }>({ ip: '127.0.0.1', port: 8765 });
  const mockWsUrl = computed(() => `ws://${serverInfo.value.ip}:${serverInfo.value.port}/ws`);
  const loadingStatus = ref(false);
  // Mock 服务启停中（状态栏按钮 loading）
  const actingMock = ref(false);
  const sending = ref(false);

  const mode = ref<'template' | 'raw'>('template');
  const templateKey = ref('');
  const params = reactive<Record<string, string>>({});
  const rawMessage = ref(
    JSON.stringify(
      {
        type: 'reply-message',
        request_id: 'demo-req-0001',
        task_id: 'demo-task-0001',
        priority: 2,
        data: { msg_list: [{ record_id: 'r001', type: 'TEXT', content: '你好，很高兴为您服务' }] },
      },
      null,
      2,
    ),
  );
  const target = ref('all');

  // 报文预览
  const previewing = ref(false);
  const previewOpen = ref(false);
  const previewText = ref('');

  const templateOptions = computed(() => templates.value.map((t) => ({ label: t.name || t.key, value: t.key })));
  const currentTemplate = computed(() => templates.value.find((t) => t.key === templateKey.value));
  const targetOptions = computed(() => [
    { label: '全部连接（广播）', value: 'all' },
    ...(status.value.rpa_connections || []).map((c) => ({
      label: `${c.cid} · ${c.nick || '-'} · ${platformName(c.channel || '')}`,
      value: c.cid,
    })),
  ]);
  const imageUrlOptions = computed(() => imageUrls.value.map((url) => ({ label: url, value: url })));

  // 连接表：内容完整换行展示（不截断），列宽自适应容器，避免出现左右滚动条
  const wrapCell = () => ({ style: { whiteSpace: 'normal', wordBreak: 'break-all' } });
  const connColumns = [
    { title: '连接 ID', dataIndex: 'cid', key: 'cid', minWidth: 140, customCell: wrapCell },
    { title: '平台', dataIndex: 'channel', key: 'channel', width: 90 },
    { title: '昵称', dataIndex: 'nick', key: 'nick', minWidth: 120, customCell: wrapCell },
    { title: '', key: 'action', width: 70 },
  ];

  /** 消息参数：只渲染需手填的 key */
  const currentVisibleParams = computed(() =>
    (currentTemplate.value?.params || []).filter((p) => !AUTO_PARAM_KEYS.includes(p.key)),
  );
  const needUserName = computed(() => (currentTemplate.value?.params || []).some((p) => p.key === 'user_name'));

  interface SessionUser {
    user_name: string;
    nick_name: string;
    conversation_id: string;
  }

  /** 从单条日志解析用户信息：detail 优先，缺失时解析 raw（data / task 两路径），无 user_name 返回 null */
  function parseUserFromLog(l: MockLogItem): SessionUser | null {
    const d: Record<string, any> = l.detail || {};
    const pick = (obj: any, key: string): string => {
      const v = obj?.[key];
      return typeof v === 'string' ? v : '';
    };
    let user_name = pick(d, 'user_name');
    let nick_name = pick(d, 'nick_name');
    let conversation_id = pick(d, 'conversation_id');
    if (!user_name && l.raw) {
      let parsed: any = null;
      try {
        parsed = JSON.parse(l.raw);
      } catch {
        parsed = null;
      }
      if (parsed && typeof parsed === 'object') {
        const data = parsed.data || parsed.task || {};
        const userObj = data.user && typeof data.user === 'object' ? data.user : {};
        user_name = pick(data, 'user_name') || pick(userObj, 'user_name') || pick(parsed, 'user_name');
        conversation_id =
          conversation_id ||
          pick(data, 'conversation_id') ||
          pick(userObj, 'conversation_id') ||
          pick(parsed, 'conversation_id');
        nick_name = nick_name || pick(data, 'nick_name') || pick(userObj, 'nick_name');
      }
    }
    if (!user_name) return null;
    return { user_name, nick_name, conversation_id };
  }

  // 选择会话：从收发日志聚合活跃用户，最近活跃的排前面
  const sessionKey = ref<string | undefined>(undefined);
  const sessionOptions = computed(() => {
    const map = new Map<string, { nick_name: string; conversation_id: string }>();
    for (let i = logs.value.length - 1; i >= 0; i--) {
      const u = parseUserFromLog(logs.value[i]);
      if (!u) continue;
      const prev = map.get(u.user_name) || { nick_name: '', conversation_id: '' };
      map.set(u.user_name, {
        nick_name: prev.nick_name || u.nick_name,
        conversation_id: prev.conversation_id || u.conversation_id,
      });
    }
    return Array.from(map.entries()).map(([user_name, info]) => ({
      label: info.nick_name && info.nick_name !== user_name ? `${info.nick_name}（${user_name}）` : user_name,
      value: user_name,
      user_name,
      ...info,
    }));
  });

  /** 连接 cid → 该连接最近收发的用户：选用连接时自动带出对应会话 */
  const connUserMap = computed(() => {
    const map = new Map<string, SessionUser>();
    logs.value.forEach((l) => {
      if (!l.cid) return;
      const u = parseUserFromLog(l);
      if (!u) return;
      const prev = map.get(l.cid);
      map.set(l.cid, {
        user_name: u.user_name,
        nick_name: prev?.nick_name || u.nick_name,
        conversation_id: prev?.conversation_id || u.conversation_id,
      });
    });
    return map;
  });

  /** 当前选中会话（供「会话信息」只读展示与字段带入） */
  const currentSession = computed(() => sessionOptions.value.find((s) => s.value === sessionKey.value));

  /** 把会话字段带入当前模板声明的同名参数（user_name / nick_name / conversation_id） */
  function applySessionToParams(session?: SessionUser) {
    if (!session || !currentTemplate.value) return;
    const declares = (k: string) => currentTemplate.value!.params.some((p) => p.key === k);
    if (declares('user_name') && session.user_name) params.user_name = session.user_name;
    if (declares('nick_name') && session.nick_name) params.nick_name = session.nick_name;
    if (declares('conversation_id') && session.conversation_id) params.conversation_id = session.conversation_id;
  }

  /** 下发 / 预览的参数：选中会话的字段先带上（后端写进报文 data），模板声明的同名参数以输入为准 */
  function buildParams(): Record<string, string> {
    const s = currentSession.value;
    const fromSession: Record<string, string> = {};
    if (s) {
      if (s.user_name) fromSession.user_name = s.user_name;
      if (s.nick_name) fromSession.nick_name = s.nick_name;
      if (s.conversation_id) fromSession.conversation_id = s.conversation_id;
    }
    return { ...fromSession, ...params };
  }

  function onSessionChange() {
    applySessionToParams(currentSession.value);
  }

  /** 按连接带出会话；返回带出的用户名，没匹配到返回空串 */
  function bringSessionOf(cid: string): string {
    if (mode.value !== 'template' || !cid || cid === 'all') return '';
    const hit = connUserMap.value.get(cid);
    if (!hit) return '';
    sessionKey.value = hit.user_name;
    applySessionToParams(currentSession.value);
    return hit.nick_name || hit.user_name;
  }

  function onTargetChange(cid: string) {
    const hit = bringSessionOf(cid);
    if (hit) {
      message.success(`已带出对应用户 ${hit}`);
    } else if (mode.value === 'template' && cid !== 'all' && sessionOptions.value.length > 1) {
      message.warning('该连接的收发记录里还没匹配到用户，请手动选择会话');
    }
  }

  function selectTarget(record: any) {
    target.value = record.cid;
    const hit = bringSessionOf(record.cid);
    message.success(hit ? `已选用连接 ${record.cid}，带出用户 ${hit}` : `已选用连接 ${record.cid}`);
  }

  /** 图片链接字段：模板参数 label 含「图片」 */
  function isImageUrlField(key: string): boolean {
    const p = currentTemplate.value?.params?.find((x) => x.key === key);
    return p ? /图片/.test(p.label || '') : false;
  }

  /** AutoComplete 过滤：包含输入文本即匹配 */
  function filterUrl(inputValue: string, option: any): boolean {
    return String(option.value).toLowerCase().includes(inputValue.toLowerCase());
  }

  let logSeq = 0;
  let timer: number | null = null;

  /** 选中的连接断开后回到广播 */
  function applyDefaultTarget() {
    const conns = status.value.rpa_connections || [];
    if (target.value !== 'all' && !conns.some((c) => c.cid === target.value)) target.value = 'all';
  }

  /** 启动 / 停止 Mock 服务（全站唯一启停入口） */
  async function actMock(kind: 'start' | 'stop') {
    const label = kind === 'start' ? '启动' : '停止';
    if (kind === 'stop') {
      const ok = await new Promise<boolean>((resolve) => {
        Modal.confirm({
          title: '停止 Mock 服务',
          content: '停止后所有活跃连接将断开，确认停止？',
          okText: '停止',
          okType: 'danger',
          cancelText: '取消',
          onOk: () => resolve(true),
          onCancel: () => resolve(false),
        });
      });
      if (!ok) return;
    }
    actingMock.value = true;
    try {
      const { data } = kind === 'start' ? await startMock() : await stopMock();
      if (data.ok) {
        message.success(data.message || `已${label}`);
      } else {
        message.error(data.error || `${label}失败`);
      }
      if (kind === 'start') await loadTemplates();
      await loadStatus();
    } catch (e: any) {
      message.error(e.response?.data?.error || `${label}失败`);
    } finally {
      actingMock.value = false;
    }
  }

  async function loadStatus(silent = false) {
    if (!silent) loadingStatus.value = true;
    try {
      const { data } = await getMockStatus();
      status.value = data;
      applyDefaultTarget();
    } catch (e: any) {
      if (!silent) message.error(e.response?.data?.error || '获取状态失败');
    } finally {
      loadingStatus.value = false;
    }
  }

  async function loadTemplates() {
    try {
      const { data } = await getMockTemplates();
      templates.value = data?.templates || [];
      const first = templateOptions.value[0]?.value;
      if (first && !templateOptions.value.some((o) => o.value === templateKey.value)) {
        templateKey.value = first;
        onTemplateChange(first);
      }
    } catch {
      /* 模板加载失败不阻塞页面 */
    }
  }

  async function loadImageUrls() {
    try {
      const { data } = await getImageUrls();
      imageUrls.value = data?.images || [];
    } catch {
      /* 图片链接加载失败不阻塞页面 */
    }
  }

  async function loadServerInfo() {
    try {
      const { data } = await getServerInfo();
      if (data?.ip) serverInfo.value = data;
    } catch {
      /* 服务器信息加载失败时使用默认值 */
    }
  }

  function onTemplateChange(key: string) {
    const t = templates.value.find((x) => x.key === key);
    if (!t) return;
    Object.keys(params).forEach((k) => delete params[k]);
    t.params.forEach((p) => {
      params[p.key] = p.default ?? '';
    });
    // 先选会话再切模板：重置后重放会话字段，避免带出丢失
    if (sessionKey.value) applySessionToParams(currentSession.value);
  }

  /** 原始报文模式：解析 JSON，失败时提示并返回 null */
  function parseRaw(): any {
    try {
      const obj = JSON.parse(rawMessage.value);
      if (!obj?.type) {
        message.error('报文缺少 type 字段');
        return null;
      }
      return obj;
    } catch {
      message.error('报文 JSON 格式错误');
      return null;
    }
  }

  async function send() {
    if (!status.value.running) {
      message.warning('Mock 服务未运行，请先启动');
      return;
    }
    const payload: Record<string, any> = { target: target.value };
    if (mode.value === 'template') {
      if (!templateKey.value) {
        message.warning('请选择模板');
        return;
      }
      // 模板声明了 user_name 但没选会话时拦截，避免下发空 user_name
      if (needUserName.value && !params.user_name) {
        message.warning(
          sessionOptions.value.length
            ? '请先在「选择会话」中选定买家，user_name 会自动带入'
            : '暂无可选会话：等客户端上报一条消息后再选择会话，user_name 会自动带入',
        );
        return;
      }
      payload.template = templateKey.value;
      payload.params = buildParams();
    } else {
      const msg = parseRaw();
      if (!msg) return;
      payload.message = msg;
    }
    sending.value = true;
    try {
      const { data } = await sendMockMessage(payload);
      if (!data.ok) {
        message.error(data.error || '下发失败');
      } else if (!data.connected) {
        message.warning('暂无活跃连接，报文只记录到消息流');
      } else {
        message.success(`已下发，成功 ${data.sent}/${data.connected}`);
      }
    } catch (e: any) {
      message.error(e.response?.data?.error || '下发失败');
    } finally {
      sending.value = false;
    }
  }

  /** 预览：模板走后端构造，与实际下发同一份逻辑（不下发） */
  async function openPreview() {
    if (mode.value === 'raw') {
      const msg = parseRaw();
      if (!msg) return;
      previewText.value = JSON.stringify(msg, null, 2);
      previewOpen.value = true;
      return;
    }
    if (!templateKey.value) {
      message.warning('请选择模板');
      return;
    }
    if (needUserName.value && !params.user_name) {
      message.warning('请先选择会话带入 user_name 再预览');
      return;
    }
    previewing.value = true;
    try {
      const { data } = await previewMockMessage({ template: templateKey.value, params: buildParams() });
      if (data.ok) {
        previewText.value = JSON.stringify(data.message, null, 2);
        previewOpen.value = true;
      } else {
        message.error(data.error || '预览失败');
      }
    } catch (e: any) {
      message.error(e.response?.data?.error || '预览失败');
    } finally {
      previewing.value = false;
    }
  }

  async function pollLogs(): Promise<void> {
    try {
      const { data } = await getMockLogs(logSeq);
      // 后端重启后序号从头计，游标比它大时整体重拉
      if (typeof data?.last_seq === 'number' && data.last_seq < logSeq) {
        logs.value = [];
        logSeq = 0;
        return pollLogs();
      }
      const items: MockLogItem[] = data?.logs || [];
      if (items.length) {
        logs.value.push(...items);
        if (logs.value.length > 500) logs.value = logs.value.slice(-500);
        // 有连接 / 断开 / 启停事件时顺带刷新连接表
        if (items.some((l) => l.kind !== 'frame')) loadStatus(true);
      }
      logSeq = data?.last_seq ?? items[items.length - 1]?.seq ?? logSeq;
    } catch {
      /* 轮询失败忽略 */
    }
  }

  /** 消息流：只取业务帧（连接/断开事件不算），recv = 客户端上报，send = 服务端下发；health 由 MessageFlowCard 过滤 */
  const flowMsgs = computed<FlowMsg[]>(() => {
    const seen = new Map<string, number>();
    return logs.value
      .filter((l) => l.kind === 'frame' && l.direction)
      .map((l) => {
        let type = l.msg_type || l.kind || 'frame';
        if (!l.msg_type && l.raw) {
          try {
            type = JSON.parse(l.raw)?.type || type;
          } catch {
            /* 非 JSON 保持原类型 */
          }
        }
        const base = `${l.seq}-${l.ts}`;
        const n = seen.get(base) || 0;
        seen.set(base, n + 1);
        const who = l.detail?.nick_name || l.detail?.user_name || '';
        return {
          key: n ? `${base}-${n}` : base,
          time: l.ts || '',
          up: l.direction === 'recv',
          type,
          meta: [platformName(l.channel || ''), who].filter(Boolean).join(' · '),
          content: l.raw || l.summary || '',
        };
      })
      .reverse();
  });

  /** 手动刷新：重置增量游标后全量拉取一次 */
  async function refreshFlow() {
    logs.value = [];
    logSeq = 0;
    await pollLogs();
  }

  onMounted(() => {
    loadStatus();
    loadTemplates();
    loadImageUrls();
    loadServerInfo();
    pollLogs();
    timer = window.setInterval(pollLogs, 2000);
  });

  onBeforeUnmount(() => {
    if (timer) window.clearInterval(timer);
  });
</script>

<style lang="less" scoped>
  @import '../settings/layout.less';

  .page {
    padding: 16px;
  }
  .mock-bar {
    margin-bottom: 12px;

    .mono {
      font-size: 12px;
    }
  }
  .hdr {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
  }
  .hdr-tools {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  .muted {
    color: var(--text-secondary);
  }
  .on {
    color: var(--hue-green-text);
    font-weight: 600;
  }
  .full {
    width: 100%;
  }
  .sub-divider {
    margin: 4px 0;
    font-size: 13px;
  }
  .raw-editor {
    max-width: 520px;
    font-family: 'JetBrains Mono', Consolas, Monaco, monospace;
  }
  .actions-item {
    margin-top: 14px;
  }
  .flow-card {
    margin-top: 16px;
  }
  .mock-conv-info {
    max-width: 560px;
  }

  /* ── 报文预览弹窗 ── */
  .preview-hint {
    margin-bottom: 10px;
    padding: 8px 10px;
    background: rgba(var(--hue-blue-rgb), 0.06);
    border: 1px solid rgba(var(--hue-blue-rgb), 0.25);
    border-radius: var(--vben-radius-lg);
    font-size: 12px;
    color: var(--text-secondary);
    line-height: 1.6;
  }
  .preview-hint :deep(code) {
    background: rgba(var(--accent-rgb), 0.08);
    padding: 1px 5px;
    border-radius: 4px;
    font-size: 12px;
  }
  .preview-json {
    max-height: 60vh;
    margin: 0;
    padding: 12px;
    overflow: auto;
    background: var(--bg-card-alt);
    border: 1px solid var(--border-color);
    border-radius: var(--vben-radius-lg);
    font-family: 'JetBrains Mono', Consolas, Monaco, monospace;
    font-size: 12px;
    line-height: 1.6;
    white-space: pre-wrap;
    word-break: break-all;
  }
  /* JSON 高亮配色（v-html 注入内容需 :deep 命中，与消息注入页/嗅探页一致） */
  .preview-json :deep(.jv-key) { color: var(--hue-blue-text); }
  .preview-json :deep(.jv-string) { color: var(--hue-green-text); }
  .preview-json :deep(.jv-number) { color: var(--hue-orange-text); }
  .preview-json :deep(.jv-bool) { color: var(--accent); }
  .preview-json :deep(.jv-null) { color: var(--text-muted); font-style: italic; }

  /* 消息参数行：label 在输入框左侧，英文 key 展示（同消息注入页消息参数布局） */
  .mock-param-row {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    margin-bottom: 12px;
  }
  .mock-param-label {
    width: 110px;
    flex-shrink: 0;
    font-size: 14px;
    line-height: 32px;
    color: var(--text-secondary);
    cursor: help;
    word-break: break-all;
  }
  .mock-param-input {
    flex: 1;
    min-width: 0;
    width: 100%;
  }
</style>
