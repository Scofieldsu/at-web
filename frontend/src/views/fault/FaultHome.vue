<template>
  <FlowTabs :tabs="tabs" />
</template>

<script lang="ts" setup>
  import { AlertOutlined, CodeOutlined, StopOutlined, WifiOutlined } from '@ant-design/icons-vue';
  import FlowTabs from '../platform/components/FlowTabs.vue';
  import type { FlowTab } from '../platform/components/FlowTabs.vue';
  import PopupSim from './PopupSim.vue';
  import ProxyIntercept from './ProxyIntercept.vue';
  import RuntimePatch from './RuntimePatch.vue';
  import WeakNet from './WeakNet.vue';

  defineOptions({ name: 'FaultHome' });

  const tabs: FlowTab[] = [
    { key: 'proxy-intercept', title: '代理拦截', icon: StopOutlined, view: ProxyIntercept },
    { key: 'weaknet', title: '弱网设置', icon: WifiOutlined, view: WeakNet },
    { key: 'popup-sim', title: '弹窗模拟', icon: AlertOutlined, view: PopupSim },
    { key: 'runtime-patch', title: '运行时补丁', icon: CodeOutlined, view: RuntimePatch },
  ];
</script>
