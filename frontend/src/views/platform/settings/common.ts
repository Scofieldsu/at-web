export type Platform = 'platform_a' | 'platform_b' | 'platform_c' | 'platform_d';

export const PLATFORMS: Platform[] = ['platform_a', 'platform_b', 'platform_c', 'platform_d'];

const PLATFORM_NAMES: Record<string, string> = {
  platform_a: '平台A',
  platform_b: '平台B',
  platform_c: '平台C',
  platform_d: '平台D',
};

export const platformName = (p: string) => PLATFORM_NAMES[p] || p;
export const PLATFORM_OPTIONS = PLATFORMS.map((p) => ({ value: p, label: platformName(p) }));
export const envLabel = (e: string) => ({ dev: '开发环境 dev', prod: '生产环境 prod' })[e] || e;

/** ISO 时间 → "MM-DD HH:mm:ss" */
export function fmt(iso?: string): string {
  if (!iso) return '-';
  return iso.replace('T', ' ').slice(5, 19);
}

/** 秒级时间戳、毫秒时间戳或 ISO 字符串 → "YYYY-MM-DD HH:mm:ss"（本地时区） */
export function fmtTime(v?: number | string | null): string {
  if (v === undefined || v === null || v === '') return '-';
  const d = typeof v === 'number' ? new Date(v < 1e12 ? v * 1000 : v) : new Date(v);
  if (Number.isNaN(d.getTime())) return String(v);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/** 秒 → "1h 2m" / "3m 5s" / "12.3s" */
export function fmtDuration(sec?: number | null): string {
  if (sec === undefined || sec === null || Number.isNaN(sec)) return '-';
  if (sec < 60) return `${sec.toFixed(sec < 10 ? 1 : 0)}s`;
  const m = Math.floor(sec / 60);
  if (m < 60) return `${m}m ${Math.round(sec % 60)}s`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

const STATUS_TEXT: Record<string, string> = {
  pending: '待执行',
  queued: '排队中',
  running: '运行中',
  success: '成功',
  passed: '通过',
  completed: '已完成',
  failed: '失败',
  error: '出错',
  stopped: '已停止',
  cancelled: '已取消',
  canceled: '已取消',
  timeout: '超时',
  skipped: '跳过',
};

const STATUS_COLOR: Record<string, string> = {
  pending: 'default',
  queued: 'default',
  running: 'processing',
  success: 'success',
  passed: 'success',
  completed: 'success',
  failed: 'error',
  error: 'error',
  timeout: 'error',
  stopped: 'default',
  cancelled: 'default',
  canceled: 'default',
  skipped: 'warning',
};

/** 任务 / 用例状态 → 中文文案 */
export const statusText = (s?: string) => (s ? STATUS_TEXT[s] || s : '-');
/** 任务 / 用例状态 → a-tag 的 color */
export const statusColor = (s?: string) => (s ? STATUS_COLOR[s] || 'default' : 'default');

/** Release Note 里的 **加粗** 按段拆开渲染，不用 v-html */
export function noteSegments(note: string) {
  return (note || '').split('**').map((text, i) => ({ text, bold: i % 2 === 1 }));
}

export const noteLines = (note: string) => (note || '').split('\n').filter((x) => x.trim());

export const plainNote = (note?: string) => (note || '').replaceAll('**', '');

/** 取后端 {error} 或 axios 错误信息 */
export function errMsg(e: any): string {
  return e?.response?.data?.error || e?.message || String(e);
}
