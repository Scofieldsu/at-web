/**
 * 演示设备状态机 — at-web 无真实设备，这里用纯内存 + 响应式 ref 模拟
 * 「双设备并行调试」的全部行为，对外暴露与真实 API 同名的方法，页面层
 * 组件写法与真实设备版保持一致，只是数据源换成内存。
 *
 * 语义动作（layout.ts 元素上的 action）在此被解释为状态迁移：
 *   open-album / back / tab-xxx / select / send / press-home / app-start ...
 *
 * 用法（index.vue 里）：
 *   const demo = useAndroidDemo();
 *   demo.connect(udid); demo.click(udid, x, y); demo.press(udid, 'back');
 */
import { reactive, readonly } from 'vue';
import type { DemoDevice } from './devices';
import { DEMO_DEVICES } from './devices';
import type { PageState } from './layout';
import { buildElements, DEMO_APP } from './layout';
import { buildTree, summarize } from './tree';

/** 相册目录里的一个文件（演示：内存记录，用于相册列表 / 刷新展示） */
interface AlbumEntry {
  name: string;
  size: string;
  time: string;
}

interface DeviceRuntime {
  udid: string;
  online: boolean;
  state: PageState;
  pushedPictures: AlbumEntry[];
  pushedVideos: AlbumEntry[];
  /** 当前前台 App（app-start / home 时更新） */
  currentApp: { package: string; activity: string };
  /** 画面帧号 — 每次「刷新/自动刷新」自增，驱动镜像重绘（模拟实时画面） */
  frame: number;
}

export type { DeviceRuntime };

const LAUNCHER = { package: 'com.android.launcher3', activity: '.Launcher' };
const VIDEO_EXTS = ['mp4', 'mov', 'avi', '3gp', 'mkv'];

function freshPageState(): PageState {
  return { page: 'home', albumTab: 'all', selected: [], battery: 80 };
}

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function fmtNow(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** 生成一条相册记录：大小按文件名稳定生成，时间优先取文件名里的 yyyyMMdd_HHmmss */
function albumEntry(name: string, video: boolean): AlbumEntry {
  const h = hash(name);
  const mb = video ? 8 + (h % 520) / 10 : 0.4 + (h % 56) / 10;
  const m = name.match(/(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})\d{2}/);
  const time = m ? `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}` : fmtNow();
  return { name, size: `${mb.toFixed(1)}M`, time };
}

function upsert(list: AlbumEntry[], entry: AlbumEntry) {
  const i = list.findIndex((e) => e.name === entry.name);
  if (i >= 0) list.splice(i, 1, entry);
  else list.push(entry);
}

function makeRuntime(dev: DemoDevice): DeviceRuntime {
  return {
    udid: dev.udid,
    online: false,
    state: freshPageState(),
    pushedPictures: [
      'IMG_20260901_103021.jpg',
      'IMG_20260902_084115.jpg',
      'IMG_20260905_190233.png',
      'Screenshot_20260907_111200.jpg',
    ].map((n) => albumEntry(n, false)),
    pushedVideos: [albumEntry('VID_20260903_142210.mp4', true)],
    currentApp: { ...LAUNCHER },
    frame: 0,
  };
}

interface DemoStore {
  devices: Record<string, DeviceRuntime>;
  /** 设备列表（含 online 标记），对齐真实 /devices 返回 */
  list: () => { udid: string; name: string; wired_udid: string; notes: string; source: string; online: boolean; in_adb: boolean }[];
  connect: (udid: string) => void;
  disconnect: (udid: string) => void;
  /** 画面重绘一帧（手动刷新 / 自动刷新 / 操作后触发都走这里，frame 自增驱动镜像） */
  tick: (udid: string) => void;
  info: (udid: string) => { udid: string; name: string; online: boolean; model: string; sdk: number; width: number; height: number; current_app: { package: string; activity: string } };
  /** 设备负载（演示：随画面帧号波动） */
  stats: (udid: string) => { cpu_percent: number; memory_mb: number };
  click: (udid: string, x: number, y: number) => void;
  swipe: (udid: string, x1: number, y1: number, x2: number, y2: number) => void;
  press: (udid: string, key: string) => void;
  input: (udid: string, text: string) => void;
  appStart: (udid: string, pkg: string) => void;
  appStop: (udid: string, pkg: string) => void;
  pushFile: (udid: string, name: string, ext: string, dir?: string) => string;
  pushAssets: (udid: string) => { pushed: string[]; failed: { name: string; error: string }[] };
  /** 相册目录的 `ls -lh` 输出（toybox 格式） */
  listAlbum: (udid: string) => { pictures: string; videos: string };
  dump: (udid: string) => { tree: any; summary: { total: number; clickable: number; checkable: number; packages: string[] }; window_size: number[]; current_app: { package: string; activity: string } };
  findSelectors: (udid: string, kind: string) => Record<string, { id: string; confidence: string; reason: string }[]>;
}

let _store: DemoStore | null = null;

export function useAndroidDemo(): DemoStore {
  if (_store) return _store;

  const devices: Record<string, DeviceRuntime> = {};
  for (const dev of DEMO_DEVICES) {
    devices[dev.udid] = makeRuntime(dev);
  }
  const store = reactive(devices) as any; // 内部响应式容器

  function rt(udid: string): DeviceRuntime | undefined {
    return (store as any)[udid];
  }

  // ── 语义动作 → 状态迁移 ──────────────────────────────────
  function applyAction(r: DeviceRuntime, action?: string, payload?: number) {
    if (!action) return;
    const s = r.state;
    if (action === 'open-album') {
      s.page = 'album';
      s.albumTab = 'all';
      s.selected = [];
      r.currentApp = { package: DEMO_APP.package, activity: DEMO_APP.activity };
      return;
    }
    if (action === 'back') {
      if (s.page === 'album') s.page = 'home';
      return;
    }
    if (action.startsWith('tab:')) {
      s.albumTab = action.slice(4) as PageState['albumTab'];
      return;
    }
    if (action === 'select') {
      if (payload === undefined) return;
      const i = s.selected.indexOf(payload);
      if (i >= 0) s.selected.splice(i, 1);
      else s.selected.push(payload);
      return;
    }
    if (action === 'send') {
      // 演示：发送后回到首页并清空选择
      s.page = 'home';
      s.selected = [];
      r.currentApp = { package: DEMO_APP.package, activity: DEMO_APP.activity };
    }
  }

  // ── 设备操作入口（页面层调用，方法名对齐真实 API） ───────
  const demo: DemoStore = {
    devices: readonly(store) as any,

    list() {
      return DEMO_DEVICES.map((d) => ({
        udid: d.udid,
        name: d.name,
        wired_udid: d.wired_udid,
        notes: d.notes,
        source: d.source,
        online: devices[d.udid]?.online || false,
        in_adb: true,
      }));
    },

    connect(udid) {
      const r = rt(udid);
      if (!r) return;
      // 模拟真实设备的连接探测（几百 ms 冷连接），演示里直接置在线
      r.online = true;
      // 已连接且停留在相册的，保持当前页；新连接默认首页
      if (!r.state.page) r.state = freshPageState();
    },

    disconnect(udid) {
      const r = rt(udid);
      if (!r) return;
      r.online = false;
      r.state = freshPageState();
      r.currentApp = { ...LAUNCHER };
    },

    tick(udid) {
      const r = rt(udid);
      if (r && r.online) r.frame += 1;
    },

    info(udid) {
      const dev = DEMO_DEVICES.find((d) => d.udid === udid);
      const r = rt(udid);
      if (!dev || !r) return { udid, name: udid, online: false, model: '', sdk: 0, width: 0, height: 0, current_app: {} as any };
      return {
        udid,
        name: dev.name,
        online: r.online,
        model: dev.model,
        sdk: dev.sdk,
        width: dev.width,
        height: dev.height,
        current_app: r.currentApp,
      };
    },

    stats(udid) {
      const r = rt(udid);
      const seed = hash(udid);
      const f = r?.frame ?? 0;
      const busy = r?.currentApp.package === DEMO_APP.package ? 14 : 0;
      return {
        cpu_percent: 6 + busy + ((seed + f * 7) % 13),
        memory_mb: 2600 + (seed % 400) + busy * 30 + ((f * 37) % 120),
      };
    },

    click(udid, x, y) {
      const r = rt(udid);
      const dev = DEMO_DEVICES.find((d) => d.udid === udid);
      if (!r || !dev || !r.online) return;
      // 按 bounds 命中元素并触发其动作（layout.hitTest 逻辑，这里内联取最小面积）
      const els = buildElements(r.state, dev);
      let best: (typeof els)[number] | null = null;
      let bestArea = Infinity;
      for (const el of els) {
        const [x1, y1, x2, y2] = el.bounds;
        if (x >= x1 && x <= x2 && y >= y1 && y <= y2) {
          const area = (x2 - x1) * (y2 - y1);
          if (area < bestArea) { bestArea = area; best = el; }
        }
      }
      applyAction(r, best?.action, best?.payload);
    },

    swipe() {
      // 演示：信息流/相册滑动不改变页面（保留当前页），仅模拟
    },

    press(udid, key) {
      const r = rt(udid);
      if (!r) return;
      if (key === 'home') {
        r.state = freshPageState();
        r.currentApp = { ...LAUNCHER };
        return;
      }
      if (key === 'back') {
        applyAction(r, 'back');
      }
      // recent / volume / power：演示无可见变化
    },

    input() {
      // 演示：不落到 UI（相册页无输入框），保留接口
    },

    appStart(udid, pkg) {
      const r = rt(udid);
      if (!r) return;
      r.state = freshPageState();
      if (pkg === DEMO_APP.package) {
        r.currentApp = { package: DEMO_APP.package, activity: DEMO_APP.activity };
      } else {
        r.currentApp = { package: pkg, activity: '.MainActivity' };
      }
    },

    appStop(udid, pkg) {
      const r = rt(udid);
      if (!r) return;
      if (r.currentApp.package === pkg) {
        r.currentApp = { ...LAUNCHER };
      }
    },

    pushFile(udid, name, ext, dir) {
      const r = rt(udid);
      if (!r) return '';
      const video = VIDEO_EXTS.includes(ext.toLowerCase().replace(/^\./, ''));
      const remote = dir || (video ? '/sdcard/DCIM/Camera/' : '/sdcard/Pictures/');
      const entry = { ...albumEntry(name, video), time: fmtNow() };
      upsert(video ? r.pushedVideos : r.pushedPictures, entry);
      return `${remote}${name}`;
    },

    pushAssets(udid) {
      const r = rt(udid);
      const pushed: string[] = [];
      if (r) {
        for (const f of ['assets_photo_01.jpg', 'assets_photo_02.jpg', 'assets_photo_03.png']) {
          upsert(r.pushedPictures, { ...albumEntry(f, false), time: fmtNow() });
          pushed.push(f);
        }
        for (const f of ['assets_video_01.mp4', 'assets_video_02.mp4']) {
          upsert(r.pushedVideos, { ...albumEntry(f, true), time: fmtNow() });
          pushed.push(f);
        }
      }
      return { pushed, failed: [] };
    },

    listAlbum(udid) {
      const r = rt(udid);
      const fmt = (files: AlbumEntry[]) => {
        if (!files.length) return 'total 0';
        const total = files.reduce((n, f) => n + parseFloat(f.size), 0);
        const lines = files.map((f) => `-rw-rw---- 1 u0_a123 media_rw ${f.size.padStart(5)} ${f.time} ${f.name}`);
        return [`total ${Math.round(total)}M`, ...lines].join('\n');
      };
      if (!r) return { pictures: 'total 0', videos: 'total 0' };
      return {
        pictures: fmt(r.pushedPictures),
        videos: fmt(r.pushedVideos),
      };
    },

    dump(udid) {
      const dev = DEMO_DEVICES.find((d) => d.udid === udid);
      const r = rt(udid);
      if (!dev || !r) return { tree: null, summary: { total: 0, clickable: 0, checkable: 0, packages: [] }, window_size: [0, 0], current_app: {} as any };
      const tree = buildTree(r.state, dev);
      return {
        tree,
        summary: summarize(tree),
        window_size: [dev.width, dev.height],
        current_app: r.currentApp,
      };
    },

    findSelectors(udid, kind) {
      const dev = DEMO_DEVICES.find((d) => d.udid === udid);
      const r = rt(udid);
      const none = { id: '', confidence: 'none', reason: '未找到（请确保在相册选择页且已选中图片）' } as { id: string; confidence: string; reason: string };
      if (!dev || !r || r.state.page !== 'album') {
        if (kind === 'all') {
          return { album_tab: [none], album_circle: [none], album_send: [none] };
        }
        return { [kind]: [none] };
      }
      const selected = r.state.selected.length > 0;
      const res: Record<string, { id: string; confidence: string; reason: string }[]> = {
        album_tab: [{ id: ':id/k3t', confidence: 'high', reason: '三个 Tab（全部/图片/视频）共用同一 id' }],
        album_circle: [
          r.state.selected.length
            ? { id: ':id/q7c', confidence: 'high', reason: `在 ${r.state.selected.length} 个格子右上角找到（圆圈选择器）` }
            : { id: ':id/q7c', confidence: 'low', reason: '找到多个候选（未选中，置信度低）' },
        ],
        album_send: [
          selected
            ? { id: ':id/w2s', confidence: 'high', reason: `文本「发送」+ enabled + 右下角（已选 ${r.state.selected.length} 张）` }
            : { id: ':id/w2s', confidence: 'none', reason: '发送按钮 disabled（请先选中一张图）' },
        ],
      };
      if (kind === 'all') return res;
      return { [kind]: res[kind] || [none] };
    },
  };

  _store = demo;
  return demo;
}
