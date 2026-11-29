<template>
  <FlowTabs :tabs="tabs" :dots="dots" />
</template>

<script lang="ts" setup>
  import { computed, onMounted, onUnmounted } from 'vue';
  import { CloudServerOutlined, EnterOutlined, RadarChartOutlined, SendOutlined } from '@ant-design/icons-vue';
  import FlowTabs from './components/FlowTabs.vue';
  import type { FlowTab, TabDot } from './components/FlowTabs.vue';
  import InjectMessage from './InjectMessage.vue';
  import MessageSend from './MessageSend.vue';
  import MessageSniffer from './MessageSniffer.vue';
  import MockServer from './mock-server/index.vue';
  import { useFaultStatusStore } from '@/store/modules/faultStatus';

  defineOptions({ name: 'MessageHome' });

  const tabs: FlowTab[] = [
    { key: 'send', title: '消息发送', icon: SendOutlined, view: MessageSend },
    { key: 'inject', title: '消息注入', icon: EnterOutlined, view: InjectMessage },
    { key: 'sniffer', title: '消息嗅探', icon: RadarChartOutlined, view: MessageSniffer },
    { key: 'mock-server', title: 'Mock Server', icon: CloudServerOutlined, view: MockServer },
  ];

  const fault = useFaultStatusStore();
  const dots = computed(() => {
    const out: Record<string, TabDot> = {};
    const batch = fault.items.find((i) => i.key === 'batch');
    if (batch) out.send = { level: 'warn', title: `自动发送进行中：${batch.detail}` };
    const rules = fault.items.find((i) => i.key === 'rules');
    if (rules) out.inject = out.sniffer = { level: 'warn', title: `WS 报文规则生效：${rules.detail}` };
    return out;
  });

  onMounted(fault.start);
  onUnmounted(fault.stop);
</script>
