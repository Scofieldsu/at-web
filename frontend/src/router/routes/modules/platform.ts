import type { RouteRecordRedirectOption } from 'vue-router';
import type { AppRouteModule } from '@/router/types';
import { LAYOUT } from '@/router/constant';

// 自动化测试平台业务路由
// 顶栏：总览 · 测试执行▾ · 模拟工具▾ · 自动化回归 · 环境准备▾ · 系统配置▾
// 配色约定：一级菜单 meta.color 填主题色相名（对应 design/themes 的 --hue-*），中心页标签也跟随这个颜色。
// 红色不进菜单，只留给错误/失败状态。外链收在顶栏右侧九宫格（AppLauncher），不占菜单位。
//
// 中心页（测试流程 / 故障模拟 / 消息模拟 / 环境准备）的每个标签都是一条真实路由，共用同一个页面组件：
//   meta.hub  同一中心页的路由共用一个组件实例，切换标签不重建页面（见 layouts/page）
//   meta.tab  该路由对应的标签 key（见 views/platform/components/FlowTabs.vue）
//   meta.group  下拉菜单里的分组标题
// 旧的 ?tab= 地址都保留为跳转。

const TestFlow = () => import('@/views/platform/TestFlow.vue');
const FaultHome = () => import('@/views/fault/FaultHome.vue');
const MessageHome = () => import('@/views/platform/MessageHome.vue');
const PrepareHome = () => import('@/views/platform/PrepareHome.vue');

/** 旧中心页地址 /xxx/home?tab=key → 对应标签的真实路由，其余 query 原样带上 */
function tabRedirect(
  base: string,
  paths: Record<string, string>,
  fallback: string,
): RouteRecordRedirectOption {
  return (to) => {
    const { tab, ...query } = to.query;
    const key = String(tab || '');
    return { path: `${base}/${paths[key] || fallback}`, query };
  };
}

function regressionRedirect(): RouteRecordRedirectOption {
  return (to) => ({ path: '/regression/index', query: to.query });
}

// ==================== 总览 ====================
const dashboard: AppRouteModule = {
  path: '/dashboard',
  name: 'DashboardIndex',
  component: LAYOUT,
  redirect: '/dashboard/index',
  meta: {
    orderNo: 10,
    icon: 'ant-design:fund-outlined',
    title: '总览',
    color: 'indigo',
    hideChildrenInMenu: true,
  },
  children: [
    {
      path: 'index',
      name: 'Dashboard',
      component: () => import('@/views/platform/Dashboard.vue'),
      meta: { title: '总览', icon: 'ant-design:fund-outlined' },
    },
  ],
};

// ==================== 测试执行 ====================
const test: AppRouteModule = {
  path: '/test',
  name: 'Test',
  component: LAYOUT,
  redirect: '/test/cases',
  meta: {
    orderNo: 20,
    icon: 'ant-design:experiment-outlined',
    title: '测试执行',
    color: 'orange',
  },
  children: [
    {
      path: 'params',
      name: 'TestPlan',
      component: TestFlow,
      meta: {
        title: '测试参数',
        icon: 'ant-design:sliders-outlined',
        hub: 'test-flow',
        tab: 'params',
        group: '日常执行',
      },
    },
    {
      path: 'cases',
      name: 'Cases',
      component: TestFlow,
      meta: {
        title: '执行用例',
        icon: 'ant-design:rocket-outlined',
        hub: 'test-flow',
        tab: 'cases',
        group: '日常执行',
      },
    },
    {
      path: 'monitor',
      name: 'Tasks',
      component: TestFlow,
      meta: {
        title: '任务记录',
        icon: 'ant-design:line-chart-outlined',
        hub: 'test-flow',
        tab: 'monitor',
        group: '日常执行',
      },
    },
    {
      path: 'report',
      name: 'TestReport',
      component: TestFlow,
      meta: {
        title: '测试报告',
        icon: 'ant-design:file-text-outlined',
        hub: 'test-flow',
        tab: 'report',
        group: '日常执行',
      },
    },
    {
      path: 'schedule',
      name: 'Schedule',
      component: () => import('@/views/platform/Schedule.vue'),
      meta: { title: '定时执行', icon: 'ant-design:clock-circle-outlined', group: '计划与记录' },
    },
    {
      path: 'ui-test',
      name: 'Stress',
      component: () => import('@/views/platform/Stress.vue'),
      meta: { title: '压力测试', icon: 'ant-design:dashboard-outlined', group: '计划与记录' },
    },
    {
      path: 'versions',
      name: 'VersionRecords',
      component: () => import('@/views/platform/VersionRecords.vue'),
      meta: { title: '版本测试记录', icon: 'ant-design:history-outlined', group: '计划与记录' },
    },
    {
      path: 'changelog',
      name: 'VersionChangelog',
      component: () => import('@/views/platform/VersionChangelog.vue'),
      meta: { title: '版本更新说明', icon: 'ant-design:file-text-outlined', group: '计划与记录' },
    },
    {
      path: 'agent-eval',
      name: 'AgentEval',
      component: () => import('@/views/platform/AgentEval.vue'),
      meta: { title: 'Agent 评测', icon: 'ant-design:robot-outlined', group: 'AI 评测' },
    },
    {
      // 任务详情：由执行用例/任务记录/定时执行/机器页等跳转进入
      path: 'monitor/:id',
      name: 'DistributedMonitor',
      component: () => import('@/views/platform/distributed/monitor.vue'),
      meta: {
        title: '任务详情',
        icon: 'ant-design:fund-projection-screen-outlined',
        hideMenu: true,
        currentActiveMenu: '/test/monitor',
      },
    },
    {
      path: 'flow',
      name: 'TestFlowLegacy',
      redirect: tabRedirect(
        '/test',
        { params: 'params', cases: 'cases', monitor: 'monitor', report: 'report' },
        'cases',
      ),
      meta: { title: '测试流程', hideMenu: true },
    },
  ],
};

// ==================== 模拟工具 ====================
// 子路由用绝对路径，沿用原来的 /fault/*、/message/* 地址
const simulate: AppRouteModule = {
  path: '/simulate',
  name: 'Simulate',
  component: LAYOUT,
  redirect: '/fault/proxy-intercept',
  meta: {
    orderNo: 30,
    icon: 'ant-design:api-outlined',
    title: '模拟工具',
    color: 'blue',
  },
  children: [
    {
      path: '/fault/proxy-intercept',
      name: 'FaultProxyIntercept',
      component: FaultHome,
      meta: {
        title: '代理拦截',
        icon: 'ant-design:stop-outlined',
        hub: 'fault',
        tab: 'proxy-intercept',
        group: '故障模拟',
      },
    },
    {
      path: '/fault/weaknet',
      name: 'FaultWeakNet',
      component: FaultHome,
      meta: {
        title: '弱网设置',
        icon: 'ant-design:wifi-outlined',
        hub: 'fault',
        tab: 'weaknet',
        group: '故障模拟',
      },
    },
    {
      path: '/fault/popup-sim',
      name: 'FaultPopupSim',
      component: FaultHome,
      meta: {
        title: '弹窗模拟',
        icon: 'ant-design:alert-outlined',
        hub: 'fault',
        tab: 'popup-sim',
        group: '故障模拟',
      },
    },
    {
      path: '/fault/runtime-patch',
      name: 'FaultRuntimePatch',
      component: FaultHome,
      meta: {
        title: '运行时补丁',
        icon: 'ant-design:code-outlined',
        hub: 'fault',
        tab: 'runtime-patch',
        group: '故障模拟',
      },
    },
    {
      path: '/message/send',
      name: 'MessageSend',
      component: MessageHome,
      meta: {
        title: '消息发送',
        icon: 'ant-design:send-outlined',
        hub: 'message',
        tab: 'send',
        group: '消息模拟',
      },
    },
    {
      path: '/message/inject',
      name: 'MessageInject',
      component: MessageHome,
      meta: {
        title: '消息注入',
        icon: 'ant-design:enter-outlined',
        hub: 'message',
        tab: 'inject',
        group: '消息模拟',
      },
    },
    {
      path: '/message/sniffer',
      name: 'MessageSniffer',
      component: MessageHome,
      meta: {
        title: '消息嗅探',
        icon: 'ant-design:radar-chart-outlined',
        hub: 'message',
        tab: 'sniffer',
        group: '消息模拟',
      },
    },
    {
      path: '/message/mock-server',
      name: 'MockServer',
      component: MessageHome,
      meta: {
        title: 'Mock Server',
        icon: 'ant-design:control-outlined',
        hub: 'message',
        tab: 'mock-server',
        group: '消息模拟',
      },
    },
    {
      path: '/fault/home',
      name: 'FaultHome',
      redirect: tabRedirect(
        '/fault',
        {
          'proxy-intercept': 'proxy-intercept',
          weaknet: 'weaknet',
          'popup-sim': 'popup-sim',
          'runtime-patch': 'runtime-patch',
        },
        'proxy-intercept',
      ),
      meta: { title: '故障模拟', hideMenu: true },
    },
    {
      path: '/message/home',
      name: 'MessageHome',
      redirect: tabRedirect(
        '/message',
        { send: 'send', inject: 'inject', sniffer: 'sniffer', 'mock-server': 'mock-server' },
        'send',
      ),
      meta: { title: '消息模拟', hideMenu: true },
    },
    {
      path: '/fault',
      name: 'Fault',
      redirect: '/fault/proxy-intercept',
      meta: { title: '故障模拟', hideMenu: true },
    },
    {
      path: '/message',
      name: 'Message',
      redirect: '/message/send',
      meta: { title: '消息模拟', hideMenu: true },
    },
  ],
};

// ==================== 自动化回归（一级直达） ====================
const regression: AppRouteModule = {
  path: '/regression',
  name: 'Regression',
  component: LAYOUT,
  redirect: '/regression/index',
  meta: {
    orderNo: 35,
    icon: 'ant-design:thunderbolt-outlined',
    title: '自动化回归',
    color: 'violet',
    hideChildrenInMenu: true,
  },
  children: [
    {
      path: 'index',
      name: 'RegressionSettings',
      component: () => import('@/views/platform/settings/RegressionSettings.vue'),
      meta: { title: '自动化回归', icon: 'ant-design:thunderbolt-outlined', hub: 'regression' },
    },
  ],
};

// ==================== 环境准备 ====================
const prepare: AppRouteModule = {
  path: '/prepare',
  name: 'Prepare',
  component: LAYOUT,
  redirect: '/prepare/env',
  meta: {
    orderNo: 40,
    icon: 'ant-design:tool-outlined',
    title: '环境准备',
    color: 'green',
  },
  children: [
    {
      path: 'env',
      name: 'EnvUsers',
      component: PrepareHome,
      meta: {
        title: '安装与账号',
        icon: 'ant-design:download-outlined',
        hub: 'prepare',
        tab: 'env',
      },
    },
    {
      path: 'proxy',
      name: 'ProxyRules',
      component: PrepareHome,
      meta: {
        title: '代理与规则',
        icon: 'ant-design:global-outlined',
        hub: 'prepare',
        tab: 'proxy',
      },
    },
    {
      path: 'machines',
      name: 'PrepareMachines',
      component: PrepareHome,
      meta: {
        title: '机器管理',
        icon: 'ant-design:cloud-server-outlined',
        hub: 'prepare',
        tab: 'machines',
      },
    },
    {
      path: 'android-debug',
      name: 'AndroidDebug',
      component: PrepareHome,
      meta: {
        title: 'Android设备',
        icon: 'ant-design:mobile-outlined',
        hub: 'prepare',
        tab: 'android',
      },
    },
    {
      path: 'home',
      name: 'PrepareHome',
      redirect: tabRedirect(
        '/prepare',
        { env: 'env', proxy: 'proxy', machines: 'machines', android: 'android-debug' },
        'env',
      ),
      meta: { title: '环境准备', hideMenu: true },
    },
  ],
};

// ==================== 系统配置 ====================
const config: AppRouteModule = {
  path: '/config',
  name: 'Config',
  component: LAYOUT,
  redirect: '/config/settings',
  meta: { orderNo: 50, icon: 'ant-design:setting-outlined', title: '系统配置', color: 'slate' },
  children: [
    {
      path: 'settings',
      name: 'ConfigPage',
      component: () => import('@/views/platform/Config.vue'),
      meta: { title: '通用配置', icon: 'ant-design:folder-open-outlined', group: '配置' },
    },
    {
      path: 'links',
      name: 'ExternalLinks',
      component: () => import('@/views/platform/settings/ExternalLinks.vue'),
      meta: { title: '外链管理', icon: 'ant-design:link-outlined', group: '配置' },
    },
    {
      path: 'regression',
      name: 'LegacyConfigRegression',
      redirect: regressionRedirect(),
      meta: { title: '自动化回归', hideMenu: true },
    },
  ],
};

export default [dashboard, test, simulate, regression, prepare, config];
