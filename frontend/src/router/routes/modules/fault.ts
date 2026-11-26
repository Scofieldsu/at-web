import type { AppRouteModule } from '@/router/types';
import { LAYOUT } from '@/router/constant';

// 故障模拟业务路由（演示版：全部数据为模拟，无真实注入）
// 子菜单改为页内标签：代理拦截 → 弱网设置 → 弹窗模拟 → 运行时补丁

const fault: AppRouteModule = {
  path: '/fault',
  name: 'Fault',
  component: LAYOUT,
  redirect: '/fault/home',
  meta: {
    orderNo: 25,
    icon: 'ant-design:bug-outlined',
    title: '故障模拟',
    color: '#e5484d',
    hideChildrenInMenu: true,
  },
  children: [
    {
      path: 'home',
      name: 'FaultHome',
      component: () => import('@/views/fault/FaultHome.vue'),
      meta: { title: '故障模拟', icon: 'ant-design:bug-outlined' },
    },
    {
      path: 'proxy-intercept',
      name: 'FaultProxyIntercept',
      redirect: { path: '/fault/home', query: { tab: 'proxy-intercept' } },
      meta: { title: '代理拦截', hideMenu: true },
    },
    {
      path: 'weaknet',
      name: 'FaultWeakNet',
      redirect: { path: '/fault/home', query: { tab: 'weaknet' } },
      meta: { title: '弱网设置', hideMenu: true },
    },
    {
      path: 'popup-sim',
      name: 'FaultPopupSim',
      redirect: { path: '/fault/home', query: { tab: 'popup-sim' } },
      meta: { title: '弹窗模拟', hideMenu: true },
    },
    {
      path: 'runtime-patch',
      name: 'FaultRuntimePatch',
      redirect: { path: '/fault/home', query: { tab: 'runtime-patch' } },
      meta: { title: '运行时补丁', hideMenu: true },
    },
  ],
};

export default fault;
