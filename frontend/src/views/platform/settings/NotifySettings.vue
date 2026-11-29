<template>
  <div class="notify-settings">
    <HelpPanel title="通知设置说明">
      <ul>
        <li><strong>钉钉</strong>：在钉钉群里创建「自定义机器人」，获取 Webhook URL</li>
        <li><strong>Teams</strong>：在 Teams 频道里添加「传入 Webhook 连接器」或使用 Workflows</li>
        <li><strong>通用 Webhook</strong>：服务器端接收 JSON 格式的通知，自行处理消息内容</li>
        <li><strong>通知事件</strong>：建议至少选择「测试失败」和「测试异常」两个事件</li>
      </ul>
      <p>控制台地址用于消息里的「查看详情」跳转链接，填写其他人能访问到的地址。</p>
    </HelpPanel>

    <div class="status-bar">
      <a-tooltip title="消息里「查看详情」链接的前缀">
        <span class="stat">
          <span class="dot" :class="form.consoleUrl ? 'ok' : 'warn'" />控制台地址
          <span v-if="form.consoleUrl" class="mono small">{{ form.consoleUrl }}</span>
          <span v-else class="warn-text">未设置，消息不带链接</span>
        </span>
      </a-tooltip>
      <span class="stat">通道 {{ form.webhooks.length }} 个，启用 {{ enabledCount }} 个</span>
      <span class="stat">结果保留 {{ form.retentionDays }} 天</span>
      <span v-if="dirty" class="stat warn-text">有未保存的修改</span>
      <span class="grow" />
      <a-button size="small" class="btn-soft-blue" :disabled="isReadOnly" @click="add('dingtalk')">
        <PlusOutlined />钉钉
      </a-button>
      <a-button size="small" class="btn-soft-purple" :disabled="isReadOnly" @click="add('teams')">
        <PlusOutlined />Teams
      </a-button>
      <a-button size="small" class="btn-soft-cyan" :disabled="isReadOnly" @click="add('generic')">
        <PlusOutlined />通用 Webhook
      </a-button>
      <a-button type="primary" size="small" :loading="saving" :disabled="isReadOnly" @click="save">
        <SaveOutlined />保存
      </a-button>
    </div>

    <a-card class="theme-card">
      <template #title>
        <span class="sec-title tint-orange"><BellOutlined />通知通道</span>
      </template>

      <a-form layout="vertical" class="compact-form">
        <a-form-item label="控制台访问地址">
          <a-input v-model:value="form.consoleUrl" placeholder="https://test-console.example.com" />
          <div class="hint">消息里「查看详情」链接的前缀。留空则消息不带链接。</div>
        </a-form-item>
      </a-form>

      <a-empty v-if="!form.webhooks.length" description="还没有通知通道，点状态条上的「钉钉」「Teams」或「通用 Webhook」添加" />
      <div v-else class="pf-cards">
        <div
          v-for="(h, index) in form.webhooks"
          :key="h.id"
          class="pf-card"
          :class="[`pf-card-${h.type}`, { off: !h.enabled }]"
        >
          <div class="pf-head">
            <span class="hook-title">
              <span class="pf-tag">{{ TYPE_META[h.type].label }}</span>
              <b class="hook-name" :title="h.name">{{ h.name || '未命名' }}</b>
            </span>
            <a-tooltip :title="h.enabled ? '已启用，点击停用（保存后生效）' : '已停用，点击启用（保存后生效）'">
              <a-switch v-model:checked="h.enabled" size="small" :disabled="isReadOnly" />
            </a-tooltip>
          </div>
          <div class="hook-events">
            <span v-for="e in h.events" :key="e" class="event-chip">{{ EVENT_LABEL[e] || e }}</span>
            <span v-if="!h.events.length" class="warn-text small">未选择事件</span>
          </div>
          <div class="pf-status">
            <span class="mono hook-url" :title="h.url">{{ h.url || '未填写 Webhook URL' }}</span>
            <span v-if="h.type === 'dingtalk' && (h.atAll || h.atMobiles?.length)">
              失败 @{{ h.atAll ? '所有人' : `${h.atMobiles?.length} 人` }}
            </span>
          </div>
          <div class="pf-actions">
            <a-button size="small" class="btn-soft-blue" @click="editingIndex = index">编辑</a-button>
            <a-button size="small" class="btn-soft-cyan" :loading="testing === index" @click="test(index)">
              测试
            </a-button>
            <a-popconfirm title="删除该通道？保存后生效" @confirm="remove(index)">
              <a-button size="small" class="btn-soft-red" :disabled="isReadOnly">删除</a-button>
            </a-popconfirm>
          </div>
        </div>
      </div>
    </a-card>

    <a-card class="theme-card mt-3">
      <template #title>
        <span class="sec-title tint-purple"><FileTextOutlined />报告与保留</span>
      </template>
      <a-form layout="inline">
        <a-form-item label="消息附带报告链接">
          <a-switch v-model:checked="form.attachReport" />
        </a-form-item>
        <a-form-item label="结果保留">
          <a-input-number v-model:value="form.retentionDays" :min="1" :max="365" addon-after="天" />
        </a-form-item>
      </a-form>
    </a-card>

    <a-drawer
      :open="editing !== null"
      :title="editing ? `${TYPE_META[editing.type].label} 通道` : ''"
      width="520"
      @close="editingIndex = null"
    >
      <a-form v-if="editing" layout="vertical">
        <a-form-item label="名称" required>
          <a-input v-model:value="editing.name" placeholder="如：测试通知群" />
        </a-form-item>
        <a-form-item label="Webhook URL" required>
          <a-input v-model:value="editing.url" :placeholder="TYPE_META[editing.type].placeholder" />
        </a-form-item>
        <template v-if="editing.type === 'dingtalk'">
          <a-form-item label="加签密钥">
            <a-input-password v-model:value="editing.secret" placeholder="机器人安全设置选「加签」时填写" />
          </a-form-item>
          <a-form-item label="失败时 @">
            <a-select v-model:value="editing.atMobiles" mode="tags" placeholder="输入手机号回车" />
            <a-checkbox v-model:checked="editing.atAll" class="mt-2">@所有人</a-checkbox>
          </a-form-item>
        </template>
        <a-form-item v-else-if="editing.type === 'teams'" label="消息格式">
          <a-radio-group v-model:value="editing.format">
            <a-radio value="adaptive_card">Adaptive Card（Workflows）</a-radio>
            <a-radio value="message_card">MessageCard（旧版连接器）</a-radio>
          </a-radio-group>
        </a-form-item>
        <a-form-item label="通知事件">
          <a-checkbox-group v-model:value="editing.events" :options="eventOptions" />
        </a-form-item>
      </a-form>
    </a-drawer>
  </div>
</template>

<script lang="ts" setup>
  import { computed, reactive, ref } from 'vue';
  import { message } from 'ant-design-vue';
  import { BellOutlined, FileTextOutlined, PlusOutlined, SaveOutlined } from '@ant-design/icons-vue';
  import HelpPanel from './components/HelpPanel.vue';
  import { useSettingsPermission } from './lib/permissions';
  import { validateNotify } from './lib/validators';

  defineOptions({ name: 'NotifySettings' });

  const { isReadOnly } = useSettingsPermission();

  type WebhookType = 'dingtalk' | 'teams' | 'generic';

  interface Webhook {
    id: string;
    type: WebhookType;
    name: string;
    url: string;
    secret?: string;
    atMobiles?: string[];
    atAll?: boolean;
    format?: string;
    events: string[];
    enabled: boolean;
  }

  interface FormData {
    consoleUrl: string;
    webhooks: Webhook[];
    attachReport: boolean;
    retentionDays: number;
  }

  const STORAGE_KEY = 'at_web_notify_settings';
  const saving = ref(false);
  const testing = ref<number | null>(null);
  const editingIndex = ref<number | null>(null);
  const originalData = ref('');

  const TYPE_META = {
    dingtalk: { label: '钉钉', placeholder: 'https://oapi.dingtalk.com/robot/send?access_token=...' },
    teams: { label: 'Teams', placeholder: 'https://xxx.webhook.office.com/webhookb2/...' },
    generic: { label: '通用 Webhook', placeholder: 'https://your-server.com/webhook' },
  };

  const EVENT_LABEL: Record<string, string> = {
    test_start: '测试开始',
    test_pass: '测试通过',
    test_fail: '测试失败',
    test_error: '测试异常',
  };

  const eventOptions = [
    { label: '测试开始', value: 'test_start' },
    { label: '测试通过', value: 'test_pass' },
    { label: '测试失败', value: 'test_fail' },
    { label: '测试异常', value: 'test_error' },
  ];

  const form = reactive<FormData>(loadSettings());

  const enabledCount = computed(() => form.webhooks.filter((h) => h.enabled).length);
  const dirty = computed(() => JSON.stringify(form) !== originalData.value);

  const editing = computed(() => {
    if (editingIndex.value === null) return null;
    return form.webhooks[editingIndex.value];
  });

  function loadSettings(): FormData {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        const data = JSON.parse(stored);
        originalData.value = stored;
        return data;
      } catch (e) {
        console.warn('Failed to parse notify settings', e);
      }
    }

    const defaults: FormData = {
      consoleUrl: 'https://test-console.example.com',
      webhooks: [
        {
          id: '1',
          type: 'dingtalk',
          name: '测试通知群',
          url: 'https://oapi.dingtalk.com/robot/send?access_token=demo',
          atMobiles: [],
          atAll: true,
          events: ['test_fail', 'test_error'],
          enabled: true,
        },
        {
          id: '2',
          type: 'teams',
          name: 'QA 频道',
          url: 'https://example.webhook.office.com/webhookb2/demo',
          format: 'adaptive_card',
          events: ['test_pass', 'test_fail'],
          enabled: false,
        },
      ],
      attachReport: true,
      retentionDays: 30,
    };
    originalData.value = JSON.stringify(defaults);
    return defaults;
  }

  function add(type: WebhookType) {
    const newWebhook: Webhook = {
      id: Date.now().toString(),
      type,
      name: '',
      url: '',
      events: ['test_fail', 'test_error'],
      enabled: true,
    };
    if (type === 'dingtalk') {
      newWebhook.atMobiles = [];
      newWebhook.atAll = false;
    }
    if (type === 'teams') {
      newWebhook.format = 'adaptive_card';
    }
    form.webhooks.push(newWebhook);
    editingIndex.value = form.webhooks.length - 1;
  }

  function remove(index: number) {
    form.webhooks.splice(index, 1);
  }

  async function test(index: number) {
    testing.value = index;
    try {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      message.success('测试消息已发送（实际为模拟）');
    } finally {
      testing.value = null;
    }
  }

  async function save() {
    if (isReadOnly.value) {
      message.warning('只读模式无法保存');
      return;
    }
    saving.value = true;
    try {
      const errors = validateNotify(form);
      if (errors.length > 0) {
        message.error(errors[0].message);
        return;
      }
      const data = JSON.stringify(form);
      localStorage.setItem(STORAGE_KEY, data);
      originalData.value = data;
      message.success('保存成功');
    } finally {
      saving.value = false;
    }
  }

  function isDirty() {
    return JSON.stringify(form) !== originalData.value;
  }

  defineExpose({ isDirty });
</script>

<style lang="less" scoped>
  @import './layout.less';

  .outline-buttons();

  .notify-settings {
    .compact-form {
      max-width: 560px;

      :deep(.ant-form-item) {
        margin-bottom: 12px;
      }
    }

    .hook-title {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }

    .hook-name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .hook-events {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      min-height: 22px;
    }

    .event-chip {
      padding: 0 6px;
      border-radius: 4px;
      background: rgba(var(--fg-rgb), 0.05);
      color: var(--text-secondary);
      font-size: 12px;
      line-height: 20px;
    }

    .hook-url {
      overflow: hidden;
      max-width: 100%;
      text-overflow: ellipsis;
      white-space: nowrap;
      word-break: normal;
    }
  }
</style>

