// 自动化回归各标签共用：按平台 / 环境 / 版本找回归任务，任务结果口径，任务和报告的跳转地址。
import type { RouteLocationRaw } from 'vue-router';
import type { RemoteTaskEntry } from '@/api/platform/distributed';
import { fmtTime, statusText } from './common';

/** 秒级时间戳 → "MM-DD HH:mm"，表格格子里放不下完整时间 */
export const fmtShort = (v?: number | null) => (v ? fmtTime(v).slice(5, 16) : '-');

/** 从安装包名里取版本号：client-1.6.9.zip → 1.6.9 */
const VERSION_RE = /(\d+\.\d+(?:\.\d+){0,2}(?:rc\d+)?)/i;

export const versionOf = (text?: string | null) => VERSION_RE.exec(text || '')?.[1] || '';

export function sameVersion(a?: string | null, b?: string | null) {
  const x = (versionOf(a) || (a || '').trim()).toLowerCase();
  const y = (versionOf(b) || (b || '').trim()).toLowerCase();
  return !!x && x === y;
}

const TERMINAL = new Set(['success', 'failed', 'stopped']);

export const isTerminal = (t: RemoteTaskEntry) => TERMINAL.has(t.status);

/** 和后端 publish.regression_passed 同口径：任务成功且没有失败 / 出错的用例 */
export function taskPassed(t: RemoteTaskEntry) {
  if (t.status !== 'success') return false;
  const s = t.summary || {};
  return (s.failed || 0) + (s.error || 0) === 0;
}

export type StepLevel = 'ok' | 'warn' | 'bad' | 'run' | 'idle';

export interface TaskResult {
  level: StepLevel;
  text: string;
  detail: string;
}

export function taskResult(t?: RemoteTaskEntry | null): TaskResult {
  if (!t) return { level: 'idle', text: '无记录', detail: '' };
  if (!isTerminal(t)) return { level: 'run', text: statusText(t.status), detail: '' };
  if (t.status === 'stopped') return { level: 'idle', text: '已停止', detail: '' };
  const s = t.summary;
  if (taskPassed(t)) {
    return { level: 'ok', text: '通过', detail: s?.total ? `${s.passed ?? 0}/${s.total} 通过` : '' };
  }
  const bad = s ? (s.failed || 0) + (s.error || 0) : 0;
  return { level: 'bad', text: '未通过', detail: bad ? `${bad} 个失败` : t.error || '' };
}

/** a-tag 的 color */
export const levelColor = (l: StepLevel) =>
  ({ ok: 'success', bad: 'error', run: 'processing', warn: 'warning', idle: 'default' })[l];

const taskTime = (t: RemoteTaskEntry) => Number(t.finished_at || t.created_at || 0);

/**
 * 某环境、平台（、版本）最近一次远程任务。
 * terminalOnly 时和后端 publish._regression_of 一样只看已结束的任务，发布中心用它对齐「回归」列。
 */
export function findRegression(
  tasks: RemoteTaskEntry[],
  opts: { env?: string; platform: string; version?: string; terminalOnly?: boolean },
) {
  let best: RemoteTaskEntry | null = null;
  for (const t of tasks) {
    if (t.platform !== opts.platform) continue;
    if (opts.env && t.env !== opts.env) continue;
    if (opts.version && !sameVersion(t.version, opts.version)) continue;
    if (opts.terminalOnly && !isTerminal(t)) continue;
    if (!best || taskTime(t) > taskTime(best)) best = t;
  }
  return best;
}

export const monitorLink = (taskId: string): RouteLocationRaw => ({
  path: '/test/monitor',
  query: { mode: 'remote', focus: taskId },
});

export const reportLink = (taskId: string): RouteLocationRaw => ({
  path: '/test/report',
  query: { task: taskId },
});
