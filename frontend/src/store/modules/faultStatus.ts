import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import http from '@/api/platform/http';

// 汇总「当前有故障在生效」的状态：弱网、代理拦截、运行时补丁、模拟弹窗、WS 报文规则、批量发送。
// 顶栏指示和模拟工具中心页的标签状态点共用；单例轮询（引用计数），页面操作后可调 refresh() 立即刷新。

export type FaultKey = 'weaknet' | 'intercept' | 'patch' | 'popup' | 'rules' | 'batch';

export interface FaultItem {
  key: FaultKey;
  label: string;
  detail: string;
  path: string;
}

/** 与 MessageSend.vue 共用：自动发送任务 ID 存在这里，切走标签也能接上 */
export const BATCH_TASK_KEY = 'at-web.messageSend.batchTaskId';

const POLL_MS = 15000;
/** 补丁状态要扫描进程，隔轮拉一次 */
const PATCH_EVERY = 2;

export const useFaultStatusStore = defineStore('fault-status', () => {
  const state = ref<Partial<Record<FaultKey, FaultItem>>>({});
  const loaded = ref(false);
  const lastAt = ref(0);

  const items = computed(() => Object.values(state.value).filter(Boolean) as FaultItem[]);
  const active = (key: FaultKey) => !!state.value[key];

  let timer: ReturnType<typeof setInterval> | null = null;
  let refs = 0;
  let tick = 0;

  function put(key: FaultKey, item: FaultItem | null) {
    const next = { ...state.value };
    if (item) next[key] = item;
    else delete next[key];
    state.value = next;
  }

  async function weaknet() {
    const { data } = await http.get('/clumsy/status');
    put(
      'weaknet',
      data?.running
        ? { key: 'weaknet', label: '弱网', detail: data.config?.preset_name || data.summary || '运行中', path: '/fault/weaknet' }
        : null,
    );
  }

  async function intercept() {
    const { data } = await http.get('/fault/intercept/status');
    const mode = data?.control?.mode;
    put(
      'intercept',
      data?.running && mode && mode !== 'off'
        ? { key: 'intercept', label: '代理拦截', detail: `CSS · ${mode}`, path: '/fault/proxy-intercept' }
        : null,
    );
  }

  async function popup() {
    const { data } = await http.get('/fault/popup/status');
    const n = Array.isArray(data?.running) ? data.running.length : 0;
    put('popup', n ? { key: 'popup', label: '模拟弹窗', detail: `${n} 个未关闭`, path: '/fault/popup-sim' } : null);
  }

  async function rules() {
    const { data } = await http.get('/proxy/status');
    const n = data?.running ? Number(data.rules_count || 0) : 0;
    put('rules', n ? { key: 'rules', label: 'WS 报文规则', detail: `${n} 条生效`, path: '/prepare/proxy' } : null);
  }

  async function patch() {
    const { data } = await http.get('/fault/patch/status');
    const a = data?.active;
    put(
      'patch',
      a && a.mode === 'always'
        ? { key: 'patch', label: '运行时补丁', detail: a.no ? `${a.no}. ${a.title}` : a.title || a.key, path: '/fault/runtime-patch' }
        : null,
    );
  }

  async function batch() {
    const id = sessionStorage.getItem(BATCH_TASK_KEY);
    if (!id) {
      put('batch', null);
      return;
    }
    const { data } = await http.get(`/ui/send-batch/${id}/status`);
    if (data?.error || data?.status !== 'running') {
      sessionStorage.removeItem(BATCH_TASK_KEY);
      put('batch', null);
      return;
    }
    put('batch', { key: 'batch', label: '批量发送', detail: `已发 ${data.sent || 0} 条`, path: '/message/send' });
  }

  async function refresh(only?: FaultKey[]) {
    const all: Record<FaultKey, () => Promise<void>> = { weaknet, intercept, popup, rules, patch, batch };
    const keys = only || (Object.keys(all) as FaultKey[]).filter((k) => k !== 'patch' || tick % PATCH_EVERY === 0);
    tick += 1;
    await Promise.allSettled(keys.map((k) => all[k]()));
    loaded.value = true;
    lastAt.value = Date.now();
  }

  function start() {
    refs += 1;
    if (timer) return;
    refresh();
    timer = setInterval(() => refresh(), POLL_MS);
  }

  function stop() {
    refs = Math.max(0, refs - 1);
    if (refs === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  return { items, loaded, lastAt, active, refresh, start, stop };
});
