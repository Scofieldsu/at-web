import type { AppRouteModule } from '@/router/types';
import { LAYOUT } from '@/router/constant';

// 自动化测试平台业务路由
// 按测试工作流分组：环境准备 → 消息模拟 → 测试执行 → 系统配置
// 配色约定：一级菜单 meta.color 按语义分配（与页面区块标题 tint 色一致）

// ==================== 总览（顶层直达，无子菜单） ====================
const dashboard: AppRouteModule = {
  path: '/dashboard',
  name: 'DashboardIndex',
  component: LAYOUT,
  redirect: '/dashboard/index',
  meta: {
    orderNo: 10,
    icon: 'ant-design:fund-outlined',
    title: '总览',
    color: '#6366f1',
    hideChildrenInMenu: true, // 隐藏子菜单，点击直达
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

// ==================== ① 环境准备 ====================
const prepare: AppRouteModule = {
  path: '/prepare',
  name: 'Prepare',
  component: LAYOUT,
  redirect: '/prepare/home',
  meta: {
    orderNo: 20,
    icon: 'ant-design:tool-outlined',
    title: '环境准备',
    color: '#30a46c',
    hideChildrenInMenu: true,
  },
  children: [
    {
      path: 'home',
      name: 'PrepareHome',
      component: () => import('@/views/platform/PrepareHome.vue'),
      meta: { title: '环境准备', icon: 'ant-design:tool-outlined' },
    },
    {
      path: 'env',
      name: 'EnvUsers',
      redirect: { path: '/prepare/home', query: { tab: 'env' } },
      meta: { title: '安装与账号', hideMenu: true },
    },
    {
      path: 'proxy',
      name: 'ProxyRules',
      redirect: { path: '/prepare/home', query: { tab: 'proxy' } },
      meta: { title: '代理与规则', hideMenu: true },
    },
    {
      path: 'machines',
      name: 'PrepareMachines',
      redirect: { path: '/prepare/home', query: { tab: 'machines' } },
      meta: { title: '机器管理', hideMenu: true },
    },
    {
      path: 'android-debug',
      name: 'AndroidDebug',
      redirect: { path: '/prepare/home', query: { tab: 'android' } },
      meta: { title: 'Android 调试', hideMenu: true },
    },
  ],
};

// ==================== ② 消息模拟 ====================
const message: AppRouteModule = {
  path: '/message',
  name: 'Message',
  component: LAYOUT,
  redirect: '/message/home',
  meta: {
    orderNo: 30,
    icon: 'ant-design:message-outlined',
    title: '消息模拟',
    color: '#0090ff',
    hideChildrenInMenu: true,
  },
  children: [
    {
      path: 'home',
      name: 'MessageHome',
      component: () => import('@/views/platform/MessageHome.vue'),
      meta: { title: '消息模拟', icon: 'ant-design:message-outlined' },
    },
    {
      path: 'send',
      name: 'MessageSend',
      redirect: { path: '/message/home', query: { tab: 'send' } },
      meta: { title: '消息发送', hideMenu: true },
    },
    {
      path: 'inject',
      name: 'MessageInject',
      redirect: { path: '/message/home', query: { tab: 'inject' } },
      meta: { title: '消息注入', hideMenu: true },
    },
    {
      path: 'sniffer',
      name: 'MessageSniffer',
      redirect: { path: '/message/home', query: { tab: 'sniffer' } },
      meta: { title: '消息嗅探', hideMenu: true },
    },
    {
      path: 'mock-server',
      name: 'MockServer',
      redirect: { path: '/message/home', query: { tab: 'mock-server' } },
      meta: { title: 'Mock Server', hideMenu: true },
    },
  ],
};

// ==================== ③ 测试执行 ====================
const test: AppRouteModule = {
  path: '/test',
  name: 'Test',
  component: LAYOUT,
  redirect: '/test/flow',
  meta: {
    orderNo: 40,
    icon: 'ant-design:experiment-outlined',
    title: '测试执行',
    color: '#f76b15',
  },
  children: [
    {
      path: 'flow',
      name: 'TestFlow',
      component: () => import('@/views/platform/TestFlow.vue'),
      meta: { title: '测试流程', icon: 'ant-design:experiment-outlined' },
    },
    {
      path: 'params',
      name: 'TestPlan',
      redirect: { path: '/test/flow', query: { tab: 'params' } },
      meta: { title: '测试参数', hideMenu: true },
    },
    {
      path: 'cases',
      name: 'Cases',
      redirect: { path: '/test/flow', query: { tab: 'cases' } },
      meta: { title: '执行用例', hideMenu: true },
    },
    {
      path: 'monitor',
      name: 'Tasks',
      redirect: { path: '/test/flow', query: { tab: 'monitor' } },
      meta: { title: '任务记录', hideMenu: true },
    },
    {
      path: 'report',
      name: 'TestReport',
      redirect: { path: '/test/flow', query: { tab: 'report' } },
      meta: { title: '测试报告', hideMenu: true },
    },
    {
      path: 'ui-test',
      name: 'Stress',
      component: () => import('@/views/platform/Stress.vue'),
      meta: { title: '压力测试', icon: 'ant-design:dashboard-outlined' },
    },
    {
      path: 'schedule',
      name: 'Schedule',
      component: () => import('@/views/platform/Schedule.vue'),
      meta: { title: '定时执行', icon: 'ant-design:clock-circle-outlined' },
    },
    {
      // 任务详情（隐藏）：由执行用例/任务记录/定时执行/机器页等跳转进入
      path: 'monitor/:id',
      name: 'DistributedMonitor',
      component: () => import('@/views/platform/distributed/monitor.vue'),
      meta: { title: '任务详情', icon: 'ant-design:fund-projection-screen-outlined', hideMenu: true },
    },
    {
      path: 'versions',
      name: 'VersionRecords',
      component: () => import('@/views/platform/VersionRecords.vue'),
      meta: { title: '版本测试记录', icon: 'ant-design:history-outlined' },
    },
    {
      path: 'changelog',
      name: 'VersionChangelog',
      component: () => import('@/views/platform/VersionChangelog.vue'),
      meta: { title: '版本更新说明', icon: 'ant-design:file-text-outlined' },
    },
  ],
};

// ==================== 系统配置（最底部） ====================
const config: AppRouteModule = {
  path: '/config',
  name: 'Config',
  component: LAYOUT,
  redirect: '/config/regression',
  meta: { orderNo: 70, icon: 'ant-design:setting-outlined', title: '系统配置', color: '#64748b' },
  children: [
    {
      path: 'regression',
      name: 'RegressionSettings',
      component: () => import('@/views/platform/settings/RegressionSettings.vue'),
      meta: { title: '自动化回归', icon: 'ant-design:thunderbolt-outlined' },
    },
    {
      path: 'links',
      name: 'ExternalLinks',
      component: () => import('@/views/platform/settings/ExternalLinks.vue'),
      meta: { title: '外链菜单', icon: 'ant-design:link-outlined' },
    },
    {
      path: 'settings',
      name: 'ConfigPage',
      component: () => import('@/views/platform/Config.vue'),
      meta: { title: '通用配置', icon: 'ant-design:folder-open-outlined' },
    },
  ],
};

export default [dashboard, prepare, message, test, config];
