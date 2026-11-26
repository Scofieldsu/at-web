<template>
  <FlowTabs :tabs="tabs" />
</template>

<script lang="ts" setup>
  import { FileTextOutlined, LineChartOutlined, RocketOutlined, SlidersOutlined } from '@ant-design/icons-vue';
  import FlowTabs from './components/FlowTabs.vue';
  import type { FlowTab } from './components/FlowTabs.vue';
  import Cases from './Cases.vue';
  import Tasks from './Tasks.vue';
  import TestPlan from './TestPlan.vue';
  import TestReport from './TestReport.vue';

  defineOptions({ name: 'TestFlow' });

  const tabs: FlowTab[] = [
    { key: 'params', title: '测试参数', icon: SlidersOutlined, view: TestPlan },
    { key: 'cases', title: '执行用例', icon: RocketOutlined, view: Cases },
    { key: 'monitor', title: '任务记录', icon: LineChartOutlined, view: Tasks },
    { key: 'report', title: '测试报告', icon: FileTextOutlined, view: TestReport },
  ];
</script>
