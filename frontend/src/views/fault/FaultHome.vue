<template>
  <FlowTabs :tabs="tabs" :dots="dots" />
</template>

<script lang="ts" setup>
  import { computed, onMounted, onUnmounted } from 'vue';
  import { AlertOutlined, CodeOutlined, StopOutlined, WifiOutlined } from '@ant-design/icons-vue';
  import FlowTabs from '../platform/components/FlowTabs.vue';
  import type { FlowTab, TabDot } from '../platform/components/FlowTabs.vue';
  import PopupSim from './PopupSim.vue';
  import ProxyIntercept from './ProxyIntercept.vue';
  import RuntimePatch from './RuntimePatch.vue';
  import WeakNet from './WeakNet.vue';
  import { useFaultStatusStore } from '@/store/modules/faultStatus';
  import type { FaultKey } from '@/store/modules/faultStatus';

  defineOptions({ name: 'FaultHome' });

  const tabs: FlowTab[] = [
    { key: 'proxy-intercept', title: '代理拦截', icon: StopOutlined, view: ProxyIntercept },
    { key: 'weaknet', title: '弱网设置', icon: WifiOutlined, view: WeakNet },
    { key: 'popup-sim', title: '弹窗模拟', icon: AlertOutlined, view: PopupSim },
    { key: 'runtime-patch', title: '运行时补丁', icon: CodeOutlined, view: RuntimePatch },
  ];

  const FAULT_OF_TAB: Record<string, FaultKey> = {
    'proxy-intercept': 'intercept',
    weaknet: 'weaknet',
    'runtime-patch': 'patch',
    'popup-sim': 'popup',
  };

  const fault = useFaultStatusStore();
  const dots = computed(() => {
    const out: Record<string, TabDot> = {};
    for (const [tab, key] of Object.entries(FAULT_OF_TAB)) {
      const item = fault.items.find((i) => i.key === key);
      if (item) out[tab] = { level: 'warn', title: `${item.label}生效中：${item.detail}` };
    }
    return out;
  });

  onMounted(fault.start);
  onUnmounted(fault.stop);
</script>
