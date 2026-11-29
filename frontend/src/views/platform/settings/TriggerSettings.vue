<template>
  <div class="trigger-settings">
    <HelpPanel title="触发与执行配置说明">
      <ul>
        <li><strong>触发条件</strong>：选择何时自动触发测试（新版本、定时、手动）</li>
        <li><strong>用例筛选</strong>：按标签、优先级或表达式筛选要执行的用例</li>
        <li><strong>执行机器</strong>：固定机器、优先级队列或负载均衡分配机器</li>
        <li><strong>失败重试</strong>：用例失败后自动重试，建议设 1-3 次</li>
      </ul>
      <p>Cron 表达式示例：<code>0 2 * * *</code>（每天凌晨 2 点）、<code>0 1 * * 0</code>（每周日凌晨 1 点）</p>
    </HelpPanel>

    <div class="status-bar">
      <span class="stat">
        <span class="dot" :class="{ ok: form.enabled }" />自动触发
        <span v-if="form.enabled">已开启</span>
        <span v-else class="warn-text">未开启</span>
      </span>
      <span class="stat">触发：{{ triggerText }}</span>
      <span class="stat">用例：{{ FILTER_LABEL[form.caseFilterMode] }}</span>
      <span class="stat">
        机器：{{ STRATEGY_LABEL[form.machineStrategy] }} · 重试 {{ form.retryTimes }} 次 · 超时
        {{ form.timeout }} 分钟
      </span>
      <span v-if="dirty" class="stat warn-text">有未保存的修改</span>
      <span class="grow" />
      <a-button type="primary" size="small" :loading="saving" :disabled="isReadOnly" @click="save">
        <SaveOutlined />保存
      </a-button>
    </div>

    <a-card class="theme-card">
      <template #title>
        <span class="sec-title tint-indigo"><ThunderboltOutlined />自动触发</span>
      </template>

      <a-form layout="vertical" class="compact-form">
        <a-form-item label="启用自动触发">
          <a-switch v-model:checked="form.enabled" />
          <div class="hint">关闭后不会自动执行测试</div>
        </a-form-item>

        <a-form-item label="触发条件">
          <a-checkbox-group v-model:value="form.triggers">
            <a-checkbox value="new_build">新版本构建完成</a-checkbox>
            <a-checkbox value="schedule">定时触发</a-checkbox>
            <a-checkbox value="manual">手动触发</a-checkbox>
          </a-checkbox-group>
        </a-form-item>

        <a-form-item v-if="form.triggers.includes('schedule')" label="定时规则">
          <a-input v-model:value="form.scheduleExpression" placeholder="0 2 * * * (每天凌晨2点)" />
          <div class="hint">Cron 表达式格式</div>
        </a-form-item>

        <a-form-item label="检查间隔">
          <a-input-number
            v-model:value="form.checkInterval"
            :min="1"
            :max="1440"
            addon-after="分钟"
          />
          <div class="hint">检查新版本的时间间隔</div>
        </a-form-item>
      </a-form>
    </a-card>

    <a-card class="theme-card mt-3">
      <template #title>
        <span class="sec-title tint-green"><FilterOutlined />用例筛选</span>
      </template>

      <a-form layout="vertical" class="compact-form">
        <a-form-item label="筛选模式">
          <a-radio-group v-model:value="form.caseFilterMode" button-style="solid">
            <a-radio-button value="tags">按标签</a-radio-button>
            <a-radio-button value="expression">表达式</a-radio-button>
            <a-radio-button value="all">全部</a-radio-button>
          </a-radio-group>
        </a-form-item>

        <template v-if="form.caseFilterMode === 'tags'">
          <a-form-item label="包含标签">
            <a-select
              v-model:value="form.includeTags"
              mode="tags"
              placeholder="输入标签名"
              :token-separators="[',']"
            />
            <div class="hint">选择包含这些标签的用例</div>
          </a-form-item>

          <a-form-item label="排除标签">
            <a-select
              v-model:value="form.excludeTags"
              mode="tags"
              placeholder="输入标签名"
              :token-separators="[',']"
            />
            <div class="hint">排除包含这些标签的用例</div>
          </a-form-item>

          <a-form-item label="优先级">
            <a-checkbox-group v-model:value="form.priorities">
              <a-checkbox value="p0">P0 - 阻塞</a-checkbox>
              <a-checkbox value="p1">P1 - 严重</a-checkbox>
              <a-checkbox value="p2">P2 - 一般</a-checkbox>
              <a-checkbox value="p3">P3 - 次要</a-checkbox>
            </a-checkbox-group>
          </a-form-item>
        </template>

        <a-form-item v-else-if="form.caseFilterMode === 'expression'" label="筛选表达式">
          <a-textarea
            v-model:value="form.filterExpression"
            :rows="3"
            placeholder="例: (priority == 'p0' or priority == 'p1') and not tag.includes('skip')"
          />
          <div class="hint">使用 JavaScript 表达式筛选用例</div>
        </a-form-item>
      </a-form>
    </a-card>

    <a-card class="theme-card mt-3">
      <template #title>
        <span class="sec-title tint-blue"><CloudServerOutlined />执行机器</span>
      </template>

      <a-form layout="vertical" class="compact-form">
        <a-form-item label="机器选择策略">
          <a-radio-group v-model:value="form.machineStrategy">
            <a-radio value="fixed">固定机器</a-radio>
            <a-radio value="priority">优先级队列</a-radio>
            <a-radio value="load_balance">负载均衡</a-radio>
          </a-radio-group>
        </a-form-item>

        <a-form-item v-if="form.machineStrategy === 'fixed'" label="执行机器">
          <a-select v-model:value="form.fixedMachines" mode="multiple" placeholder="选择机器">
            <a-select-option v-for="m in availableMachines" :key="m.id" :value="m.id">
              {{ m.name }} ({{ m.ip }})
            </a-select-option>
          </a-select>
        </a-form-item>

        <a-form-item v-if="form.machineStrategy === 'priority'" label="机器优先级">
          <div class="priority-list">
            <div v-for="(id, idx) in form.machinePriority" :key="id" class="priority-item">
              <span class="priority-num">{{ idx + 1 }}</span>
              <span class="priority-name">{{ getMachineName(id) }}</span>
              <div class="priority-actions">
                <a-button size="small" type="text" :disabled="idx === 0" @click="movePriority(idx, -1)">
                  <UpOutlined />
                </a-button>
                <a-button
                  size="small"
                  type="text"
                  :disabled="idx === form.machinePriority.length - 1"
                  @click="movePriority(idx, 1)"
                >
                  <DownOutlined />
                </a-button>
              </div>
            </div>
          </div>
          <div class="hint">按优先级顺序选择第一台空闲机器</div>
        </a-form-item>

        <a-form-item label="失败重试">
          <a-input-number v-model:value="form.retryTimes" :min="0" :max="10" />
          <div class="hint">测试失败后自动重试次数</div>
        </a-form-item>

        <a-form-item label="超时时间">
          <a-input-number v-model:value="form.timeout" :min="1" :max="720" addon-after="分钟" />
        </a-form-item>
      </a-form>
    </a-card>
  </div>
</template>

<script lang="ts" setup>
  import { computed, reactive, ref } from 'vue';
  import { message } from 'ant-design-vue';
  import {
    CloudServerOutlined,
    FilterOutlined,
    SaveOutlined,
    ThunderboltOutlined,
    UpOutlined,
    DownOutlined,
  } from '@ant-design/icons-vue';
  import HelpPanel from './components/HelpPanel.vue';
  import { useSettingsPermission } from './lib/permissions';
  import { validateTrigger } from './lib/validators';

  defineOptions({ name: 'TriggerSettings' });

  const { isReadOnly } = useSettingsPermission();

  interface FormData {
    enabled: boolean;
    triggers: string[];
    scheduleExpression: string;
    checkInterval: number;
    caseFilterMode: 'tags' | 'expression' | 'all';
    includeTags: string[];
    excludeTags: string[];
    priorities: string[];
    filterExpression: string;
    machineStrategy: 'fixed' | 'priority' | 'load_balance';
    fixedMachines: string[];
    machinePriority: string[];
    retryTimes: number;
    timeout: number;
  }

  const STORAGE_KEY = 'at_web_trigger_settings';

  const saving = ref(false);
  const originalData = ref('');

  const availableMachines = [
    { id: '1', name: '测试机 1', ip: '192.168.1.100' },
    { id: '2', name: '测试机 2', ip: '192.168.1.101' },
    { id: '3', name: '测试机 3', ip: '192.168.1.102' },
  ];

  const form = reactive<FormData>(loadSettings());

  const TRIGGER_LABEL: Record<string, string> = {
    new_build: '新版本构建',
    schedule: '定时',
    manual: '手动',
  };
  const FILTER_LABEL: Record<FormData['caseFilterMode'], string> = {
    tags: '按标签',
    expression: '表达式',
    all: '全部',
  };
  const STRATEGY_LABEL: Record<FormData['machineStrategy'], string> = {
    fixed: '固定机器',
    priority: '优先级队列',
    load_balance: '负载均衡',
  };

  const triggerText = computed(
    () =>
      form.triggers
        .map((t) => (t === 'schedule' ? `定时（${form.scheduleExpression}）` : TRIGGER_LABEL[t] || t))
        .join('、') || '未选择',
  );
  const dirty = computed(() => JSON.stringify(form) !== originalData.value);

  function loadSettings(): FormData {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        const data = JSON.parse(stored);
        originalData.value = stored;
        return data;
      } catch (e) {
        console.warn('Failed to parse trigger settings', e);
      }
    }

    const defaults: FormData = {
      enabled: false,
      triggers: ['new_build'],
      scheduleExpression: '0 2 * * *',
      checkInterval: 10,
      caseFilterMode: 'tags',
      includeTags: [],
      excludeTags: ['skip', 'wip'],
      priorities: ['p0', 'p1'],
      filterExpression: '',
      machineStrategy: 'priority',
      fixedMachines: [],
      machinePriority: ['1', '2', '3'],
      retryTimes: 2,
      timeout: 60,
    };
    originalData.value = JSON.stringify(defaults);
    return defaults;
  }

  function getMachineName(id: string) {
    const machine = availableMachines.find(m => m.id === id);
    return machine ? `${machine.name} (${machine.ip})` : id;
  }

  function movePriority(index: number, direction: number) {
    const newIndex = index + direction;
    if (newIndex < 0 || newIndex >= form.machinePriority.length) return;
    const temp = form.machinePriority[index];
    form.machinePriority[index] = form.machinePriority[newIndex];
    form.machinePriority[newIndex] = temp;
  }

  async function save() {
    if (isReadOnly.value) {
      message.warning('只读模式无法保存');
      return;
    }
    saving.value = true;
    try {
      const errors = validateTrigger(form);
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

  .trigger-settings {
    .compact-form {
      :deep(.ant-form-item) {
        margin-bottom: 16px;
      }
    }

    .priority-list {
      max-width: 560px;
      padding: 4px 8px;
      border: 1px solid var(--border-color);
      border-radius: 8px;
    }

    .priority-item {
      display: flex;
      align-items: center;
      padding: 8px;
      border-bottom: 1px solid var(--border-light);

      &:last-child {
        border-bottom: none;
      }
    }

    .priority-num {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 24px;
      height: 24px;
      margin-right: 12px;
      background: rgba(var(--accent-rgb), 0.12);
      color: var(--accent);
      border-radius: 50%;
      font-size: 12px;
      font-weight: 600;
    }

    .priority-name {
      flex: 1;
      font-size: 13px;
    }

    .priority-actions {
      display: flex;
      gap: 4px;
    }
  }
</style>
