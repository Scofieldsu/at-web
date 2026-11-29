<template>
  <FlowTabs :tabs="tabs" :dots="dots" />
</template>

<script lang="ts" setup>
  import { computed, onMounted } from 'vue';
  import { useRoute } from 'vue-router';
  import { CloudServerOutlined, DownloadOutlined, GlobalOutlined, MobileOutlined } from '@ant-design/icons-vue';
  import FlowTabs from './components/FlowTabs.vue';
  import type { FlowTab, TabDot } from './components/FlowTabs.vue';
  import { ensureMachineHealth, machineHealth } from './components/machineHealth';
  import AndroidDebug from './android-debug/index.vue';
  import Machines from './distributed/machines.vue';
  import EnvUsers from './EnvUsers.vue';
  import ProxyRules from './ProxyRules.vue';

  defineOptions({ name: 'PrepareHome' });

  const tabs: FlowTab[] = [
    { key: 'env', title: '安装与账号', icon: DownloadOutlined, view: EnvUsers },
    { key: 'proxy', title: '代理与规则', icon: GlobalOutlined, view: ProxyRules },
    { key: 'machines', title: '机器管理', icon: CloudServerOutlined, view: Machines },
    { key: 'android', title: 'Android设备', icon: MobileOutlined, view: AndroidDebug },
  ];

  const route = useRoute();

  const dots = computed(() => {
    const out: Record<string, TabDot> = {};
    const offline = machineHealth.value?.offline || [];
    if (offline.length) {
      const names = offline.slice(0, 5).join('、') + (offline.length > 5 ? ' 等' : '');
      out.machines = { level: 'bad', title: `${offline.length} 台机器离线：${names}` };
    }
    return out;
  });

  // 机器管理标签自己会拉列表并写入快照
  onMounted(() => {
    if (route.meta.tab !== 'machines') ensureMachineHealth();
  });
</script>
