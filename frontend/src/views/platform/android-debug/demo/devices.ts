/**
 * 演示设备定义 — at-web 无真实 Android 设备，虚拟两台机器模拟「双设备并行调试」。
 *
 * 设备契约与真实后端 /devices 返回保持一致：
 *  - 设备 1：1080×2400 常规手机（与用例坐标基准一致）
 *  - 设备 2：1200×2670 超长屏（刘海屏），用于验证坐标按比例兜底
 * 前端镜像按 width*scale / height*scale 等比缩放渲染，DOM 内元素用百分比布局，
 * 因此不同分辨率下版式一致。
 */

export interface DemoDevice {
  udid: string;
  name: string;
  wired_udid: string;
  notes: string;
  source: 'config' | 'adb';
  model: string;
  brand: string;
  sdk: number;
  android_version: string;
  width: number;
  height: number;
  /** 刘海屏（高度 >= 2300 且比例 < 0.48） */
  hasNotch: boolean;
}

function notch(width: number, height: number): boolean {
  return height >= 2300 && width / height < 0.48;
}

export const DEMO_DEVICES: DemoDevice[] = [
  {
    udid: '10.0.0.101:5555',
    name: '设备 1 · 常规手机',
    wired_udid: 'DEMO0001A',
    notes: '有线 udid: DEMO0001A · 演示 App 主力调试机（演示虚拟设备）',
    source: 'config',
    model: 'Virtual Phone A',
    brand: 'Demo',
    sdk: 34,
    android_version: 'Android 14 (SDK 34)',
    width: 1080,
    height: 2400,
    hasNotch: notch(1080, 2400),
  },
  {
    udid: '10.0.0.102:5555',
    name: '设备 2 · 超长屏',
    wired_udid: 'DEMO0002B',
    notes: '有线 udid: DEMO0002B · 超长屏验证坐标缩放兜底（演示虚拟设备）',
    source: 'config',
    model: 'Virtual Phone B',
    brand: 'Demo',
    sdk: 34,
    android_version: 'Android 14 (SDK 34)',
    width: 1200,
    height: 2670,
    hasNotch: notch(1200, 2670),
  },
];

export function deviceByUdid(udid: string): DemoDevice | undefined {
  return DEMO_DEVICES.find((d) => d.udid === udid);
}
