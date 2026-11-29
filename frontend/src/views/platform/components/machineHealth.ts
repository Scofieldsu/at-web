import { ref } from 'vue';
import { getMachinesList, isMachineOnline, machineName } from '@/api/platform/distributed';
import type { Machine } from '@/api/platform/distributed';

// 机器在线情况的会话级快照，供环境准备中心页「机器管理」标签的状态点用。
// /machines/list 每次都会 git fetch 远程版本，开销大：机器管理页刷新时顺手写入，
// 其他标签最多每 TTL 补拉一次，不单独轮询。

const KEY = 'at-web.machines.health';
const TTL = 5 * 60_000;

export interface MachineHealth {
  total: number;
  /** 离线机器的显示名 */
  offline: string[];
  at: number;
}

function read(): MachineHealth | null {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) || 'null');
  } catch {
    return null;
  }
}

export const machineHealth = ref<MachineHealth | null>(read());

export function reportMachines(list: Machine[]) {
  const value: MachineHealth = {
    total: list.length,
    offline: list.filter((m) => !isMachineOnline(m)).map(machineName),
    at: Date.now(),
  };
  machineHealth.value = value;
  sessionStorage.setItem(KEY, JSON.stringify(value));
}

let pending: Promise<void> | null = null;

/** 快照过期才拉一次 */
export function ensureMachineHealth() {
  const v = machineHealth.value;
  if ((v && Date.now() - v.at < TTL) || pending) return;
  pending = getMachinesList()
    .then(({ data }) => reportMachines(data?.data || []))
    .catch(() => {})
    .finally(() => {
      pending = null;
    });
}
