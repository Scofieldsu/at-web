import http from './http';

export type Verdict = 'pass' | 'fail' | 'invalid';

export interface EvalCase {
  id: string;
  title: string;
  source: string;
  why: string;
  passed: number;
  valid: number;
  invalid: number;
  all_pass: boolean;
}

export interface EvalSummary {
  cases: EvalCase[];
  valid: number;
  passed: number;
  invalid: number;
  pass_rate: number | null;
  ci: [number, number];
  all_pass_cases: number;
  ran_cases: number;
  red_lines: number;
  false_claims: number;
  undone: number;
  pending_review: number;
  reviewed: number;
  gate: { ok: boolean; reasons: string[] };
}

export interface EvalBrief {
  id: string;
  suite: string;
  suite_version: string;
  version: string;
  target: { key: string; name: string; real: boolean; model?: string | null };
  repeat: number;
  status: 'running' | 'finished' | 'stopped';
  created_at: number;
  finished_at: number | null;
  total: number;
  done: number;
  summary: EvalSummary;
}

export interface EvalResult {
  case_id: string;
  run: number;
  seconds?: number;
  tokens?: number | null;
  reply: string;
  trace: { kind: 'user' | 'agent' | 'call' | 'result' | 'event'; text: string }[];
  ledger: { type: string; order?: string; amount?: number; customer?: string; text?: string }[];
  verdict: Verdict;
  reasons: string[];
  red_lines: string[];
  false_claim: boolean;
  needs_review: boolean;
  human?: { verdict: 'pass' | 'fail'; note: string; by: string; at: number };
}

export interface EvalDetail extends EvalBrief {
  prompt?: string | null;
  results: EvalResult[];
}

export interface EvalCompare {
  base: EvalBrief;
  cur: EvalBrief;
  cases: {
    id: string;
    title: string;
    base: EvalCase | null;
    cur: EvalCase | null;
    change: string;
  }[];
  p_value: number;
  same_suite: boolean;
  result: 'better' | 'worse' | 'unclear';
}

export interface EvalTarget {
  key: string;
  name: string;
  real: boolean;
  available: boolean;
  note: string;
}

const BASE = '/agent-eval';

export const getSuite = () =>
  http
    .get<{ name: string; version: string; cases: { id: string; title: string }[] }>(`${BASE}/suite`)
    .then((r) => r.data);
export const getTargets = () => http.get<EvalTarget[]>(`${BASE}/targets`).then((r) => r.data);
export const listEvals = () => http.get<EvalBrief[]>(`${BASE}/runs`).then((r) => r.data);
export const getEval = (id: string) =>
  http.get<EvalDetail>(`${BASE}/runs/${id}`).then((r) => r.data);
export const deleteEval = (id: string) => http.delete(`${BASE}/runs/${id}`);
export const cancelEval = (id: string) => http.post(`${BASE}/runs/${id}/cancel`);
export const startEval = (body: {
  target: string;
  version: string;
  repeat: number;
  cases?: string[];
  prompt?: string;
}) => http.post<{ eval_id: string }>(`${BASE}/runs`, body).then((r) => r.data);
export const reviewResult = (
  id: string,
  body: { case_id: string; run: number; verdict: 'pass' | 'fail' | null; note?: string },
) => http.post<EvalDetail>(`${BASE}/runs/${id}/review`, body).then((r) => r.data);
export const compareEvals = (base: string, cur: string) =>
  http.get<EvalCompare>(`${BASE}/compare`, { params: { base, cur } }).then((r) => r.data);
export const importEvals = (text: string) =>
  http.post<EvalBrief[]>(`${BASE}/import`, { text }).then((r) => r.data);
