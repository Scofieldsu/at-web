<template>
  <div class="device-settings">
    <HelpPanel title="基础设备配置说明">
      <p>配置测试执行所需的基础设备和依赖服务：</p>
      <ul>
        <li><strong>测试设备</strong>：添加 Android/iOS 真机或模拟器，填写设备名称和 ADB 地址</li>
        <li><strong>默认设备</strong>：未指定执行机器时使用该设备</li>
        <li><strong>依赖服务</strong>：配置测试服务、Mock 服务、数据库和对象存储地址</li>
      </ul>
      <p>提示：设备地址格式为 <code>IP:端口</code>，如 <code>192.168.1.100:5555</code></p>
    </HelpPanel>

    <div class="status-bar">
      <span class="stat">设备 {{ form.devices.length }} 台，启用 {{ enabledCount }} 台</span>
      <span class="stat">
        <span class="dot" :class="defaultDevice ? 'ok' : 'warn'" />默认设备
        <span v-if="defaultDevice" class="mono small">{{ defaultDevice.name }}</span>
        <span v-else class="warn-text">未设置</span>
      </span>
      <span class="stat">服务地址已填 {{ filledServices }}/4</span>
      <span v-if="dirty" class="stat warn-text">有未保存的修改</span>
      <span class="grow" />
      <a-button type="primary" size="small" :loading="saving" :disabled="isReadOnly" @click="save">
        <SaveOutlined />保存
      </a-button>
    </div>

    <a-card class="theme-card">
      <template #title>
        <span class="sec-title tint-green"><DatabaseOutlined />测试设备</span>
      </template>

      <a-alert v-if="isReadOnly" type="warning" show-icon message="当前为只读模式，无法修改配置" class="mb-3" />

      <a-form layout="vertical" class="compact-form">
        <a-form-item label="默认测试设备">
          <a-select v-model:value="form.defaultDevice" placeholder="选择默认设备" allow-clear :disabled="isReadOnly">
            <a-select-option v-for="dev in form.devices" :key="dev.id" :value="dev.id">
              {{ dev.name }} - {{ dev.address }}
            </a-select-option>
          </a-select>
          <div class="hint">未指定设备时使用该设备运行测试</div>
        </a-form-item>

        <a-form-item label="设备列表">
          <a-table
            :data-source="form.devices"
            :columns="deviceColumns"
            :pagination="false"
            size="small"
            row-key="id"
          >
            <template #bodyCell="{ column, record, index }">
              <template v-if="column.key === 'name'">
                <a-input v-model:value="record.name" size="small" placeholder="设备名称" :disabled="isReadOnly" />
              </template>
              <template v-else-if="column.key === 'address'">
                <a-input v-model:value="record.address" size="small" placeholder="192.168.1.100:5555" :disabled="isReadOnly" />
              </template>
              <template v-else-if="column.key === 'type'">
                <a-select v-model:value="record.type" size="small" style="width: 120px" :disabled="isReadOnly">
                  <a-select-option value="android">Android</a-select-option>
                  <a-select-option value="ios">iOS</a-select-option>
                  <a-select-option value="simulator">模拟器</a-select-option>
                </a-select>
              </template>
              <template v-else-if="column.key === 'enabled'">
                <a-switch v-model:checked="record.enabled" size="small" :disabled="isReadOnly" />
              </template>
              <template v-else-if="column.key === 'action'">
                <a-button size="small" class="btn-soft-red" :disabled="isReadOnly" @click="removeDevice(index)">
                  删除
                </a-button>
              </template>
            </template>
          </a-table>
          <a-button class="mt-2 btn-soft-blue" size="small" :disabled="isReadOnly" @click="addDevice">
            <PlusOutlined />添加设备
          </a-button>
        </a-form-item>
      </a-form>
    </a-card>

    <a-card class="theme-card mt-3">
      <template #title>
        <span class="sec-title tint-blue"><ApiOutlined />依赖服务</span>
      </template>

      <a-form layout="vertical" class="compact-form service-grid">
        <a-form-item label="测试服务地址">
          <a-input v-model:value="form.services.testService" placeholder="http://example.com:8080" />
        </a-form-item>
        <a-form-item label="Mock 服务地址">
          <a-input v-model:value="form.services.mockService" placeholder="http://example.com:3000" />
        </a-form-item>
        <a-form-item label="数据库地址">
          <a-input v-model:value="form.services.database" placeholder="postgres://example.com:5432" />
        </a-form-item>
        <a-form-item label="对象存储地址">
          <a-input v-model:value="form.services.storage" placeholder="http://example.com:9000" />
        </a-form-item>
      </a-form>
      <div class="hint">这些服务地址会在测试执行时使用</div>
    </a-card>
  </div>
</template>

<script lang="ts" setup>
  import { computed, reactive, ref } from 'vue';
  import { message } from 'ant-design-vue';
  import { ApiOutlined, DatabaseOutlined, PlusOutlined, SaveOutlined } from '@ant-design/icons-vue';
  import HelpPanel from './components/HelpPanel.vue';
  import { useSettingsPermission } from './lib/permissions';
  import { validateDevices } from './lib/validators';

  defineOptions({ name: 'DeviceSettings' });

  const { isReadOnly } = useSettingsPermission();

  interface Device {
    id: string;
    name: string;
    address: string;
    type: 'android' | 'ios' | 'simulator';
    enabled: boolean;
  }

  interface FormData {
    defaultDevice: string;
    devices: Device[];
    services: {
      testService: string;
      mockService: string;
      database: string;
      storage: string;
    };
  }

  const STORAGE_KEY = 'at_web_device_settings';

  const saving = ref(false);
  const originalData = ref('');

  const form = reactive<FormData>(loadSettings());

  const enabledCount = computed(() => form.devices.filter((d) => d.enabled).length);
  const defaultDevice = computed(() => form.devices.find((d) => d.id === form.defaultDevice));
  const filledServices = computed(() => Object.values(form.services).filter((v) => !!v).length);
  const dirty = computed(() => JSON.stringify(form) !== originalData.value);

  function loadSettings(): FormData {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        const data = JSON.parse(stored);
        originalData.value = stored;
        return data;
      } catch (e) {
        console.warn('Failed to parse device settings', e);
      }
    }
    
    const defaults: FormData = {
      defaultDevice: '',
      devices: [
        { id: '1', name: '测试机 1', address: '192.168.1.100:5555', type: 'android', enabled: true },
        { id: '2', name: 'iOS 模拟器', address: 'localhost:8100', type: 'simulator', enabled: true },
      ],
      services: {
        testService: 'http://test.example.com:8080',
        mockService: 'http://mock.example.com:3000',
        database: 'postgres://db.example.com:5432/testdb',
        storage: 'http://storage.example.com:9000',
      },
    };
    originalData.value = JSON.stringify(defaults);
    return defaults;
  }

  const deviceColumns = [
    { title: '设备名称', key: 'name', width: 150 },
    { title: '地址', key: 'address', width: 200 },
    { title: '类型', key: 'type', width: 120 },
    { title: '启用', key: 'enabled', width: 80 },
    { title: '操作', key: 'action', width: 100 },
  ];

  function addDevice() {
    form.devices.push({
      id: Date.now().toString(),
      name: '',
      address: '',
      type: 'android',
      enabled: true,
    });
  }

  function removeDevice(index: number) {
    form.devices.splice(index, 1);
  }

  async function save() {
    if (isReadOnly.value) {
      message.warning('只读模式无法保存');
      return;
    }

    saving.value = true;
    try {
      // 验证
      const errors = validateDevices(form);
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

  .device-settings {
    .compact-form {
      :deep(.ant-form-item) {
        margin-bottom: 12px;
      }
    }

    .service-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 0 16px;
    }
  }
</style>
