<template>
  <div class="publish-settings">
    <HelpPanel title="发布配置说明">
      <ul>
        <li><strong>发布条件</strong>：满足这些条件后才允许自动发布</li>
        <li><strong>目标环境</strong>：发布到预发布还是生产，建议先发预发布验证</li>
        <li><strong>发布策略</strong>：蓝绿部署无停机，灰度发布可控风险</li>
        <li><strong>自动回滚</strong>：发布后若检测到异常，自动回滚到上一版本</li>
        <li><strong>发布钩子</strong>：可对接 CI/CD 系统，实现流水线联动</li>
      </ul>
    </HelpPanel>

    <div class="status-bar">
      <span class="stat">
        <span class="dot" :class="{ ok: form.enabled }" />自动发布
        <span v-if="form.enabled">已开启</span>
        <span v-else class="warn-text">未开启</span>
      </span>
      <span class="stat">目标：{{ ENV_LABEL[form.targetEnv] }}</span>
      <span class="stat">
        策略：{{ STRATEGY_LABEL[form.strategy] }}
        <template v-if="form.strategy === 'canary'">（{{ form.canaryPercent }}%）</template>
      </span>
      <span class="stat">
        回滚：{{ form.autoRollback ? `自动，监控 ${form.rollbackCheckMinutes} 分钟` : '手动' }}
      </span>
      <span v-if="dirty" class="stat warn-text">有未保存的修改</span>
      <span class="grow" />
      <a-button type="primary" size="small" :loading="saving" :disabled="isReadOnly" @click="save">
        <SaveOutlined />保存
      </a-button>
    </div>

    <a-card class="theme-card">
      <template #title>
        <span class="sec-title tint-orange"><RocketOutlined />自动发布</span>
      </template>

      <a-form layout="vertical" class="compact-form">
        <a-form-item label="启用自动发布">
          <a-switch v-model:checked="form.enabled" />
          <div class="hint">关闭后测试通过也不会自动发布</div>
        </a-form-item>

        <a-form-item label="发布条件">
          <a-checkbox-group v-model:value="form.conditions">
            <a-checkbox value="all_pass">所有用例通过</a-checkbox>
            <a-checkbox value="p0_pass">P0 用例通过</a-checkbox>
            <a-checkbox value="manual_approve">需要人工审批</a-checkbox>
          </a-checkbox-group>
        </a-form-item>

        <a-form-item label="目标环境">
          <a-radio-group v-model:value="form.targetEnv">
            <a-radio value="staging">预发布环境</a-radio>
            <a-radio value="production">生产环境</a-radio>
            <a-radio value="both">两者都发布</a-radio>
          </a-radio-group>
        </a-form-item>

        <a-form-item label="发布策略">
          <a-select v-model:value="form.strategy" placeholder="选择发布策略">
            <a-select-option value="immediate">立即发布</a-select-option>
            <a-select-option value="scheduled">定时发布</a-select-option>
            <a-select-option value="canary">灰度发布</a-select-option>
            <a-select-option value="blue_green">蓝绿部署</a-select-option>
          </a-select>
        </a-form-item>

        <a-form-item v-if="form.strategy === 'scheduled'" label="发布时间">
          <a-date-picker v-model:value="form.scheduledTime" show-time format="YYYY-MM-DD HH:mm" />
        </a-form-item>

        <a-form-item v-if="form.strategy === 'canary'" label="灰度比例">
          <a-slider v-model:value="form.canaryPercent" :marks="{ 0: '0%', 25: '25%', 50: '50%', 75: '75%', 100: '100%' }" />
        </a-form-item>
      </a-form>
    </a-card>

    <a-card class="theme-card mt-3">
      <template #title>
        <span class="sec-title tint-blue"><HistoryOutlined />发布历史与回滚</span>
      </template>

      <a-form layout="vertical" class="compact-form">
        <a-form-item label="保留历史版本">
          <a-input-number v-model:value="form.keepVersions" :min="1" :max="100" />
          <div class="hint">超过此数量的旧版本会被清理</div>
        </a-form-item>

        <a-form-item label="启用自动回滚">
          <a-switch v-model:checked="form.autoRollback" />
          <div class="hint">发布后检测到异常时自动回滚</div>
        </a-form-item>

        <a-form-item v-if="form.autoRollback" label="检测时长">
          <a-input-number v-model:value="form.rollbackCheckMinutes" :min="1" :max="60" addon-after="分钟" />
          <div class="hint">发布后持续监控此时长，发现异常立即回滚</div>
        </a-form-item>
      </a-form>
    </a-card>

    <a-card class="theme-card mt-3">
      <template #title>
        <span class="sec-title tint-green"><ApiOutlined />发布钩子</span>
      </template>

      <a-form layout="vertical" class="compact-form">
        <a-form-item label="发布前钩子 URL">
          <a-input v-model:value="form.preDeployHook" placeholder="https://your-api.com/pre-deploy" />
          <div class="hint">发布前会调用此接口，失败则中止发布</div>
        </a-form-item>

        <a-form-item label="发布后钩子 URL">
          <a-input v-model:value="form.postDeployHook" placeholder="https://your-api.com/post-deploy" />
          <div class="hint">发布成功后调用此接口</div>
        </a-form-item>
      </a-form>
    </a-card>
  </div>
</template>

<script lang="ts" setup>
  import { computed, reactive, ref } from 'vue';
  import { message } from 'ant-design-vue';
  import type { Dayjs } from 'dayjs';
  import dayjs from 'dayjs';
  import { ApiOutlined, HistoryOutlined, RocketOutlined, SaveOutlined } from '@ant-design/icons-vue';
  import HelpPanel from './components/HelpPanel.vue';
  import { useSettingsPermission } from './lib/permissions';
  import { validatePublish } from './lib/validators';

  defineOptions({ name: 'PublishSettings' });

  const { isReadOnly } = useSettingsPermission();

  interface FormData {
    enabled: boolean;
    conditions: string[];
    targetEnv: 'staging' | 'production' | 'both';
    strategy: 'immediate' | 'scheduled' | 'canary' | 'blue_green';
    scheduledTime?: Dayjs;
    canaryPercent: number;
    keepVersions: number;
    autoRollback: boolean;
    rollbackCheckMinutes: number;
    preDeployHook: string;
    postDeployHook: string;
  }

  const STORAGE_KEY = 'at_web_publish_settings';
  const saving = ref(false);
  const originalData = ref('');

  const DEFAULTS: FormData = {
    enabled: false,
    conditions: ['all_pass', 'manual_approve'],
    targetEnv: 'staging',
    strategy: 'immediate',
    canaryPercent: 10,
    keepVersions: 10,
    autoRollback: false,
    rollbackCheckMinutes: 10,
    preDeployHook: '',
    postDeployHook: '',
  };

  const form = reactive<FormData>(loadSettings());

  const ENV_LABEL: Record<FormData['targetEnv'], string> = {
    staging: '预发布环境',
    production: '生产环境',
    both: '预发布 + 生产',
  };
  const STRATEGY_LABEL: Record<FormData['strategy'], string> = {
    immediate: '立即发布',
    scheduled: '定时发布',
    canary: '灰度发布',
    blue_green: '蓝绿部署',
  };
  const dirty = computed(() => serialize() !== originalData.value);

  function serialize(): string {
    return JSON.stringify({ ...form, scheduledTime: form.scheduledTime?.toISOString() });
  }

  function loadSettings(): FormData {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        const raw = JSON.parse(stored);
        originalData.value = stored;
        return { ...DEFAULTS, ...raw, scheduledTime: raw.scheduledTime ? dayjs(raw.scheduledTime) : undefined };
      } catch (e) {
        console.warn('Failed to parse publish settings', e);
      }
    }
    originalData.value = JSON.stringify(DEFAULTS);
    return { ...DEFAULTS };
  }

  async function save() {
    if (isReadOnly.value) {
      message.warning('只读模式无法保存');
      return;
    }
    if (form.strategy === 'scheduled' && !form.scheduledTime) {
      message.error('定时发布需要选择发布时间');
      return;
    }
    const errors = validatePublish(form);
    if (errors.length > 0) {
      message.error(errors[0].message);
      return;
    }
    saving.value = true;
    try {
      const data = serialize();
      localStorage.setItem(STORAGE_KEY, data);
      originalData.value = data;
      message.success('保存成功');
    } finally {
      saving.value = false;
    }
  }

  function isDirty() {
    return serialize() !== originalData.value;
  }

  defineExpose({ isDirty });
</script>

<style lang="less" scoped>
  @import './layout.less';

  .outline-buttons();

  .publish-settings {
    .compact-form :deep(.ant-form-item) {
      margin-bottom: 16px;
    }
  }
</style>
