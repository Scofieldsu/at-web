<template>
  <div class="page pr-grid">
    <!-- 左列：代理控制 -->
    <div class="pr-left">
      <a-card class="theme-card">
        <template #title>
          <div class="hdr">
            <span class="sec-title tint-green"><GlobalOutlined />代理状态</span>
            <a-button :loading="loading" size="small" @click="loadStatus">刷新</a-button>
          </div>
        </template>

        <a-descriptions :column="2" bordered>
          <a-descriptions-item label="运行状态">
            <a-tag :color="status.running ? 'success' : 'default'">
              {{ status.running ? '运行中' : '已停止' }}
            </a-tag>
          </a-descriptions-item>
          <a-descriptions-item label="是否本服务管理">
            <a-tag :color="status.managed ? 'success' : 'warning'">
              {{ status.managed ? '是' : '外部启动 / 否' }}
            </a-tag>
          </a-descriptions-item>
          <a-descriptions-item label="规则数">{{ status.rules_count ?? '-' }}</a-descriptions-item>
          <a-descriptions-item label="PID">{{ status.pid ?? '-' }}</a-descriptions-item>
          <a-descriptions-item label="API 地址" :span="2">{{ status.url || '-' }}</a-descriptions-item>
        </a-descriptions>

        <div class="actions">
          <a-button type="primary" :loading="acting" :disabled="status.running" @click="act('start')">启动</a-button>
          <a-button :loading="acting" @click="act('restart')">重启</a-button>
          <a-button danger :loading="acting" :disabled="!status.running" @click="act('stop')">停止</a-button>
          <a-checkbox v-model:checked="setSystemProxy" class="sys-proxy">同时设置系统代理</a-checkbox>
        </div>
      </a-card>

      <a-card class="theme-card">
        <template #title>
          <div class="hdr">
            <span class="sec-title tint-blue">
              <ApiOutlined />活跃 WebSocket 连接
              <span v-if="flows.length" class="count">{{ flows.length }}</span>
            </span>
            <a-button :loading="loadingFlows" size="small" @click="loadFlows">刷新</a-button>
          </div>
        </template>
        <a-table
          :data-source="flows"
          :columns="flowColumns"
          row-key="flow_id"
          size="small"
          :pagination="false"
          :scroll="{ y: 320 }"
          class="theme-table"
          :locale="{ emptyText: status.running ? '暂无活跃连接' : '代理未运行' }"
        />
      </a-card>

      <!-- Mock WebSocket 只在 Mock Server 页启停，这里只读 -->
      <a-card class="theme-card">
        <template #title>
          <div class="hdr">
            <span class="sec-title tint-indigo"><DashboardOutlined />Mock Websocket</span>
            <div class="hdr-actions">
              <a-button :loading="loadingMock" size="small" @click="loadMockStatus">刷新</a-button>
              <router-link to="/message/mock-server" class="go-link">去 Mock Server →</router-link>
            </div>
          </div>
        </template>
        <a-descriptions :column="2" bordered>
          <a-descriptions-item label="服务状态">
            <a-tag :color="mockStatus.running ? 'success' : 'default'">
              {{ mockStatus.running ? '运行中' : '已停止' }}
            </a-tag>
          </a-descriptions-item>
          <a-descriptions-item label="客户端连接">
            <a-tag :color="mockConnections.length ? 'green' : 'default'">
              {{ mockConnections.length }} 个
            </a-tag>
          </a-descriptions-item>
          <a-descriptions-item label="监听地址" :span="2">ws://{{ mockInfo.ip }}:{{ mockInfo.port }}</a-descriptions-item>
        </a-descriptions>
        <div class="muted hint">启动、停止和下发消息请到 Mock Server 页操作。</div>
      </a-card>
    </div>

    <!-- 右列：规则管理（复用 RuleManager 组件，表格宽度自适应） -->
    <div class="pr-right">
      <RuleManager @changed="loadStatus" />
    </div>
  </div>
</template>

<script lang="ts" setup>
  defineOptions({ name: 'ProxyRules' });
  import { ref, computed, onMounted } from 'vue';
  import { message } from 'ant-design-vue';
  import { ApiOutlined, DashboardOutlined, GlobalOutlined } from '@ant-design/icons-vue';
  import http from '@/api/platform/http';
  import { getMockStatus, getServerInfo } from '@/api/platform/mock-server';
  import RuleManager from '@/components/platform/RuleManager.vue';
  import { useFaultStatusStore } from '@/store/modules/faultStatus';

  const fault = useFaultStatusStore();

  const status = ref<any>({});
  const loading = ref(false);
  const acting = ref(false);
  const setSystemProxy = ref(true);

  const ACT_TEXT: Record<string, string> = { start: '启动', restart: '重启', stop: '停止' };

  async function loadStatus() {
    loading.value = true;
    try {
      const { data } = await http.get('/proxy/status');
      status.value = data;
    } catch (e: any) {
      message.error(e.response?.data?.error || '获取代理状态失败');
    } finally {
      loading.value = false;
    }
  }

  async function act(kind: string) {
    acting.value = true;
    const text = ACT_TEXT[kind] || kind;
    try {
      const body =
        kind === 'stop'
          ? { restore_system_proxy: setSystemProxy.value }
          : { set_system_proxy: setSystemProxy.value };
      const { data } = await http.post(`/proxy/${kind}`, body);
      if (data.success === false) {
        message.error(data.error || `${text}失败`);
      } else {
        message.success(`${text}成功`);
      }
      await loadStatus();
      loadFlows();
      fault.refresh(['rules']);
    } catch (e: any) {
      message.error(e.response?.data?.error || `${text}失败`);
    } finally {
      acting.value = false;
    }
  }

  // ── 活跃 WebSocket 连接（代理正在拦截的连接） ──
  const flows = ref<any[]>([]);
  const loadingFlows = ref(false);
  const flowColumns = [
    { title: 'Flow ID', dataIndex: 'flow_id', key: 'flow_id', width: 180 },
    { title: 'URL', dataIndex: 'url', key: 'url', ellipsis: true },
  ];

  async function loadFlows() {
    loadingFlows.value = true;
    try {
      const { data } = await http.get('/proxy/flows');
      flows.value = Array.isArray(data) ? data : [];
    } catch (e: any) {
      message.error('获取连接列表失败');
    } finally {
      loadingFlows.value = false;
    }
  }

  // ── Mock Websocket（8765 模拟服务端）：只读状态 + 客户端连接数 ──
  const mockStatus = ref<any>({ running: false });
  const mockInfo = ref<{ ip: string; port: number }>({
    ip: import.meta.env.VITE_MOCK_SERVER_HOST || '127.0.0.1',
    port: Number(import.meta.env.VITE_MOCK_SERVER_PORT) || 8765
  });
  const loadingMock = ref(false);

  const mockConnections = computed(() => mockStatus.value.rpa_connections || []);

  async function loadMockStatus() {
    loadingMock.value = true;
    try {
      const { data } = await getMockStatus();
      mockStatus.value = data || { running: false };
    } catch (e: any) {
      message.error(e.response?.data?.error || '获取 Mock 状态失败');
    } finally {
      loadingMock.value = false;
    }
  }

  async function loadMockInfo() {
    try {
      const { data } = await getServerInfo();
      mockInfo.value = { ip: data.ip, port: data.port };
    } catch {
      /* 使用 .env 中的默认地址 */
    }
  }

  onMounted(() => {
    loadStatus();
    loadFlows();
    loadMockStatus();
    loadMockInfo();
  });
</script>

<style scoped>
.page {
  padding: 16px;
}
/* 左右功能区布局：左列代理控制、连接、Mock 只读，右列规则管理 */
.pr-grid {
  display: grid;
  grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
  gap: 16px;
  align-items: start;
}
.pr-left {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}
.pr-right {
  min-width: 0;
}
@media (max-width: 1100px) {
  .pr-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
.hdr {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.hdr-actions {
  display: inline-flex;
  align-items: center;
  gap: 12px;
}
.go-link {
  font-size: 13px;
  font-weight: normal;
}
.count {
  margin-left: 6px;
  padding: 0 6px;
  border-radius: 8px;
  background: rgba(var(--hue-blue-rgb), 0.12);
  color: var(--hue-blue-text);
  font-size: 12px;
  line-height: 18px;
}
.actions {
  margin-top: 16px;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.sys-proxy {
  margin-left: 4px;
}
.muted {
  color: var(--text-muted);
}
.hint {
  margin-top: 10px;
  font-size: 12px;
}
</style>
