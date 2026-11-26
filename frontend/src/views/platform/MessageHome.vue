<template>
  <FlowTabs :tabs="tabs" />
</template>

<script lang="ts" setup>
  import { CloudServerOutlined, EnterOutlined, RadarChartOutlined, SendOutlined } from '@ant-design/icons-vue';
  import FlowTabs from './components/FlowTabs.vue';
  import type { FlowTab } from './components/FlowTabs.vue';
  import InjectMessage from './InjectMessage.vue';
  import MessageSend from './MessageSend.vue';
  import MessageSniffer from './MessageSniffer.vue';
  import MockServer from './mock-server/index.vue';

  defineOptions({ name: 'MessageHome' });

  const tabs: FlowTab[] = [
    { key: 'send', title: '消息发送', icon: SendOutlined, view: MessageSend },
    { key: 'inject', title: '消息注入', icon: EnterOutlined, view: InjectMessage },
    { key: 'sniffer', title: '消息嗅探', icon: RadarChartOutlined, view: MessageSniffer },
    { key: 'mock-server', title: 'Mock Server', icon: CloudServerOutlined, view: MockServer },
  ];
</script>
