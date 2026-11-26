<template>
  <FlowTabs :tabs="tabs" />
</template>

<script lang="ts" setup>
  import { CloudServerOutlined, DownloadOutlined, GlobalOutlined, MobileOutlined } from '@ant-design/icons-vue';
  import FlowTabs from './components/FlowTabs.vue';
  import type { FlowTab } from './components/FlowTabs.vue';
  import AndroidDebug from './android-debug/index.vue';
  import Machines from './distributed/machines.vue';
  import EnvUsers from './EnvUsers.vue';
  import ProxyRules from './ProxyRules.vue';

  defineOptions({ name: 'PrepareHome' });

  const tabs: FlowTab[] = [
    { key: 'env', title: '安装与账号', icon: DownloadOutlined, view: EnvUsers },
    { key: 'proxy', title: '代理与规则', icon: GlobalOutlined, view: ProxyRules },
    { key: 'machines', title: '机器管理', icon: CloudServerOutlined, view: Machines },
    { key: 'android', title: 'Android 调试', icon: MobileOutlined, view: AndroidDebug },
  ];
</script>
