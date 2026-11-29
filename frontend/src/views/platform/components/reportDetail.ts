import type { Router } from 'vue-router';
import http from '@/api/platform/http';

export interface ReportPhase {
  outcome?: string;
  duration?: number;
  stdout?: string;
  longrepr?: any;
}

export interface ReportTest {
  nodeid: string;
  outcome: string;
  duration?: number;
  message: string;
  setup?: ReportPhase;
  call?: ReportPhase;
  teardown?: ReportPhase;
  metadata?: Record<string, any>;
}

/** 报告详情（pytest-json-report 中详情抽屉用到的部分） */
export interface ReportData {
  summary: Record<string, number>;
  duration: number;
  tests: ReportTest[];
}

/** 远程任务按 task_id 走 Master 转发；本地报告按结果文件名读取 */
export interface ReportSource {
  remote: boolean;
  taskId?: string;
  file?: string;
}

export function extractMsg(t: any): string {
  const call = t?.call || {};
  if (call.outcome === 'failed') {
    const lr = call.longrepr;
    if (typeof lr === 'string') return lr;
    if (lr && lr.reprcrash) return lr.reprcrash.message || '';
  }
  return '';
}

/** 没有 tests 数组（无结果文件）时返回 null */
export function normalizeReport(data: any): ReportData | null {
  if (!data || !Array.isArray(data.tests)) return null;
  return {
    summary: data.summary || {},
    duration: data.duration || 0,
    tests: data.tests.map((t: any) => ({
      nodeid: t.nodeid,
      outcome: t.outcome,
      duration: t.duration,
      message: extractMsg(t),
      setup: t.setup,
      call: t.call,
      teardown: t.teardown,
      metadata: t.metadata,
    })),
  };
}

export async function fetchReport(src: ReportSource): Promise<ReportData | null> {
  const { data } = src.remote
    ? await http.get(`/tasks/${src.taskId}/result`)
    : await http.get(`/cases/history/${src.file}`);
  return normalizeReport(data);
}

export const isFailOutcome = (o?: string) => o === 'failed' || o === 'error';

/** 失败 / 出错用例的 nodeid（去重） */
export function failedNodeids(r: ReportData | null | undefined): string[] {
  if (!r) return [];
  return [...new Set(r.tests.filter((t) => isFailOutcome(t.outcome)).map((t) => t.nodeid).filter(Boolean))];
}

/** 跨页约定：sessionStorage['at-web.cases.preselect']，执行用例页读完即删 */
export interface CasePreselect {
  platform?: string;
  cases: string[];
  machine?: string;
  mode?: 'local' | 'remote';
  source?: string;
}

export const PRESELECT_KEY = 'at-web.cases.preselect';

export function rerunCases(router: Router, p: CasePreselect) {
  const payload: CasePreselect = { cases: [...new Set(p.cases.filter(Boolean))] };
  if (p.platform) payload.platform = p.platform;
  if (p.machine) payload.machine = p.machine;
  if (p.mode) payload.mode = p.mode;
  if (p.source) payload.source = p.source;
  sessionStorage.setItem(PRESELECT_KEY, JSON.stringify(payload));
  router.push({ path: '/test/cases', query: { preselect: '1' } });
}
