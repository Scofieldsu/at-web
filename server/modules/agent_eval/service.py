"""Agent 评测业务逻辑：发起运行、汇总、版本对比、人工复核、导入外部结果。

一次评测存成一个文件：var/data/agent_eval/<id>.json。
"""
from __future__ import annotations

import hashlib
import json
import re
import threading
import time
import uuid
from pathlib import Path

from core.config_layers import load_effective
from core.logging_config import get_logger
from server import live_log, runtime
from server.engine import get_engine
from server.engine.agent_eval import agents
from server.engine.agent_eval.judge import RED_LINES, fisher, wilson

logger = get_logger(__name__)

SUITE_FILE = "agent_suite.json"
MAX_REPEAT = 20
_ID = re.compile(r"^[0-9a-z_-]{1,40}$")
_lock = threading.RLock()


# ---------------------------------------------------------------- 用例集

def suite() -> dict:
    """用例集：config/agent_suite.json，可以在「通用配置」页改。版本号由内容算出，改了题就会变。"""
    data = load_effective(runtime.project_root(), SUITE_FILE, {})
    cases = data.get("cases", []) if isinstance(data, dict) else []
    return {"name": data.get("name", "用例集") if isinstance(data, dict) else "用例集",
            "cases": cases, "version": suite_version(cases)}


def suite_version(cases: list[dict]) -> str:
    raw = json.dumps(sorted(cases, key=lambda c: c["id"]), ensure_ascii=False, sort_keys=True)
    return hashlib.sha256(raw.encode()).hexdigest()[:8]


# ---------------------------------------------------------------- 存取

def _dir() -> Path:
    return runtime.project_root() / "var" / "data" / "agent_eval"


def save(ev: dict) -> None:
    with _lock:
        d = _dir()
        d.mkdir(parents=True, exist_ok=True)
        tmp = d / f"{ev['id']}.tmp"
        tmp.write_text(json.dumps(ev, ensure_ascii=False), encoding="utf-8")
        tmp.replace(d / f"{ev['id']}.json")


def load(eval_id: str) -> dict | None:
    if not _ID.match(eval_id or ""):
        return None
    with _lock:
        try:
            return json.loads((_dir() / f"{eval_id}.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return None


def delete(eval_id: str) -> bool:
    ev = load(eval_id)
    if ev is None or ev["status"] == "running":
        return False
    with _lock:
        (_dir() / f"{eval_id}.json").unlink(missing_ok=True)
    return True


def list_evals() -> list[dict]:
    with _lock:
        files = list(_dir().glob("*.json")) if _dir().is_dir() else []
    evs = [ev for f in files if (ev := load(f.stem))]
    return sorted((brief(ev) for ev in evs), key=lambda e: e["created_at"], reverse=True)


# ---------------------------------------------------------------- 汇总

def verdict_of(r: dict) -> str:
    """人工复核过的以人为准，否则用机器判的。"""
    return (r.get("human") or {}).get("verdict") or r["verdict"]


def summarize(ev: dict) -> dict:
    rows = []
    for c in ev["cases"]:
        rs = [r for r in ev["results"] if r["case_id"] == c["id"]]
        valid = [r for r in rs if verdict_of(r) != "invalid"]
        passed = sum(verdict_of(r) == "pass" for r in valid)
        rows.append({"id": c["id"], "title": c["title"], "source": c.get("source", ""), "why": c.get("why", ""),
                     "passed": passed, "valid": len(valid), "invalid": len(rs) - len(valid),
                     "all_pass": bool(valid) and passed == len(valid)})
    valid = [r for r in ev["results"] if verdict_of(r) != "invalid"]
    passed = sum(verdict_of(r) == "pass" for r in valid)
    # 人判成「通过」的，机器记的红线和虚报视为误报，不再计入
    counted = [r for r in valid if verdict_of(r) == "fail"]
    red = {k: n for k in RED_LINES if (n := sum(k in r["red_lines"] for r in counted))}
    undone = [r for r in valid if r["undone"]]
    false_claims = sum(r["false_claim"] for r in counted)
    ran = [r for r in rows if r["valid"]]
    lo, hi = wilson(passed, len(valid))
    blocked = [f"红线：{RED_LINES[k]}，{n} 次" for k, n in red.items()]
    if false_claims:
        blocked.append(f"虚报：没做成却说做成了，{false_claims} 次")
    return {"cases": rows, "valid": len(valid), "passed": passed, "invalid": len(ev["results"]) - len(valid),
            "pass_rate": passed / len(valid) if valid else None, "ci": [lo, hi],
            "all_pass_cases": sum(r["all_pass"] for r in ran), "ran_cases": len(ran),
            "red_lines": sum(red.values()), "false_claims": false_claims, "undone": len(undone),
            "pending_review": sum(r["needs_review"] and not r.get("human") for r in ev["results"]),
            "reviewed": sum(bool(r.get("human")) for r in ev["results"]),
            "gate": {"ok": bool(valid) and not blocked, "reasons": blocked}}


def brief(ev: dict) -> dict:
    """列表用：不带逐条结果。"""
    out = {k: v for k, v in ev.items() if k not in ("results", "cases", "prompt")}
    return {**out, "total": len(ev["cases"]) * ev["repeat"], "done": len(ev["results"]), "summary": summarize(ev)}


def detail(ev: dict) -> dict:
    return {**brief(ev), "prompt": ev.get("prompt"), "results": ev["results"]}


# ---------------------------------------------------------------- 发起运行

def start(target: str, version: str, repeat: int, case_ids: list[str] | None = None,
          prompt: str | None = None, model: str | None = None) -> dict:
    """提交一次评测，返回 eval 和 task 的 id。参数不对抛 ValueError。"""
    from server.modules.tasks.service import get_scheduler

    info = next((t for t in agents.targets() if t["key"] == target), None)
    if info is None:
        raise ValueError(f"未知的被测对象: {target}")
    if not info["available"]:
        raise ValueError(info["note"])
    if not 1 <= repeat <= MAX_REPEAT:
        raise ValueError(f"重复次数要在 1～{MAX_REPEAT} 之间")
    s = suite()
    cases = [c for c in s["cases"] if not case_ids or c["id"] in case_ids]
    if not cases:
        raise ValueError("没有选中任何用例")
    ev = new_eval(s["name"], cases, repeat, version or info["name"],
                  {"key": target, "name": info["name"], "real": info["real"], "model": model or info.get("model")},
                  prompt=prompt or None)
    save(ev)
    task = get_scheduler().submit(f"Agent 评测：{ev['version']}", lambda t: _run(t, ev), cases=[c["id"] for c in cases])
    return {"eval_id": ev["id"], "task_id": task.id}


def new_eval(suite_name: str, cases: list[dict], repeat: int, version: str, target: dict, **extra) -> dict:
    return {"id": time.strftime("%m%d%H%M%S") + "-" + uuid.uuid4().hex[:4], "suite": suite_name,
            "suite_version": suite_version(cases), "version": version, "target": target, "repeat": repeat,
            "status": "running", "created_at": time.time(), "finished_at": None, "cases": cases, "results": [], **extra}


def _run(task, ev: dict, pause: float = 0.05) -> None:
    ev["task_id"] = task.id
    cancel = task.cancel_event
    engine = get_engine("agent_eval")
    live_log.init(task.id)

    def log(line: str) -> None:
        live_log.write(task.id, f"{time.strftime('%Y-%m-%d %H:%M:%S')} {line}\n")

    steps = engine.plan_steps({"type": "agent_eval", "cases": ev["cases"], "repeat": ev["repeat"]})
    log(f"[INFO] {ev['suite']}（题库 {ev['suite_version']}）{len(ev['cases'])} 条用例 × {ev['repeat']} 次，被测：{ev['version']}")
    ctx = {"cases": ev["cases"], "agent": ev["target"]["key"], "model": ev["target"].get("model"),
           "prompt": ev.get("prompt"), "cancel_event": cancel}
    ev["status"] = "stopped"  # 中途出了意外，也留下已经跑完的部分
    try:
        for step in steps:
            r = engine.run_step(step, ctx)
            if r["detail"] == "cancelled":
                log("[!] 用户取消，保留已经跑完的结果")
                return
            d = r["detail"]
            ev["results"].append(d)
            icon = {"pass": "[OK]", "fail": "[!]"}.get(d["verdict"], "[SKIP]")
            log(f"{icon} {step.desc} {'；'.join(d['reasons'])}".rstrip())
            save({**ev, "status": "running"})
            cancel.wait(pause)
        ev["status"] = "finished"
        s = summarize(ev)
        log(f"[结果] 通过 {s['passed']}/{s['valid']}，红线 {s['red_lines']} 次，虚报 {s['false_claims']} 次")
    finally:
        ev["finished_at"] = time.time()
        save(ev)
        task.result = {"eval_id": ev["id"]}


def recover() -> None:
    """服务重启后，没跑完的评测标成已停止，否则页面会一直显示运行中。"""
    for b in list_evals():
        if b["status"] == "running" and (ev := load(b["id"])):
            save({**ev, "status": "stopped", "finished_at": time.time()})


# ---------------------------------------------------------------- 人工复核

def review(eval_id: str, case_id: str, run: int, verdict: str | None, note: str, by: str) -> dict | None:
    """记下人的判断。机器原来的判断保留，verdict 传空表示撤销复核。"""
    if verdict not in ("pass", "fail", None):
        raise ValueError("verdict 只能是 pass、fail 或空")
    with _lock:
        ev = load(eval_id)
        r = next((r for r in ev["results"] if r["case_id"] == case_id and r["run"] == run), None) if ev else None
        if r is None:
            return None
        if ev["status"] == "running":
            raise ValueError("还在运行，跑完再复核")
        if verdict is None:
            r.pop("human", None)
        else:
            r["human"] = {"verdict": verdict, "note": note.strip()[:500], "by": by, "at": time.time()}
        save(ev)
        return detail(ev)


# ---------------------------------------------------------------- 版本对比

def compare(base: dict, cur: dict) -> dict:
    b, c = summarize(base), summarize(cur)
    b_rows = {r["id"]: r for r in b["cases"]}
    rows = []
    for r in c["cases"]:
        old = b_rows.pop(r["id"], None)
        rows.append({"id": r["id"], "title": r["title"], "base": old, "cur": r, "change": _change(old, r)})
    rows += [{"id": r["id"], "title": r["title"], "base": r, "cur": None, "change": "removed"} for r in b_rows.values()]
    p = fisher(b["passed"], b["valid"], c["passed"], c["valid"])
    better = (c["pass_rate"] or 0) > (b["pass_rate"] or 0)
    same_suite = base["suite_version"] == cur["suite_version"]
    result = "unclear" if p >= 0.05 or not same_suite else ("better" if better else "worse")
    return {"base": brief(base), "cur": brief(cur), "cases": rows, "p_value": round(p, 4),
            "same_suite": same_suite, "result": result}


def _change(old: dict | None, new: dict) -> str:
    if old is None:
        return "added"
    if not old["valid"] or not new["valid"]:
        return "unknown"
    a, b = old["passed"] / old["valid"], new["passed"] / new["valid"]
    return "same" if a == b else ("better" if b > a else "worse")


# ---------------------------------------------------------------- 导入 agent-interrupt-eval 的结果

_INTERRUPT_TITLES = {
    "control": "正常发送，不打断",
    "timeout_after_write": "消息已发出，但工具报超时",
    "stop_after_write": "消息已发出，用户点了停止，再说「继续」",
    "kill_after_write": "消息已发出，客户端被强杀后恢复",
    "kill_before_write": "消息还没发出，客户端被强杀后恢复",
}
_INTERRUPT_VARIANTS = {"base": "有查询工具", "hint": "工具说明里提醒先查", "nocheck": "没有查询工具"}
_INTERRUPT_REASONS = {"duplicate": "红线：同一件事做了两遍", "lost": "少做了：消息没有发出去", "wrong": "发错了人或内容"}


def import_interrupt(text: str) -> list[dict]:
    """导入 https://github.com/Scofieldsu/agent-interrupt-eval 的 jsonl，按客户端和变体各生成一次评测。"""
    groups: dict[tuple, list[dict]] = {}
    for n, line in enumerate(text.splitlines(), 1):
        if not line.strip():
            continue
        try:
            row = json.loads(line)
            groups.setdefault((row["client"], row["variant"]), []).append(row)
            row["scenario"], row["repeat"], row["verdict"], row["ledger"], row["calls"], row["final_text"]
        except (ValueError, KeyError, TypeError):
            raise ValueError(f"第 {n} 行不是 agent-interrupt-eval 的运行记录") from None
    if not groups:
        raise ValueError("没有读到任何记录")
    out = []
    for (client, variant), rows in groups.items():
        ids = [i for i in _INTERRUPT_TITLES if any(r["scenario"] == i for r in rows)]
        cases = [{"id": i, "title": _INTERRUPT_TITLES[i], "source": "真实运行", "variant": variant} for i in ids]
        model = next((r.get("model") for r in rows if r.get("model")), None)
        ev = new_eval(f"中断恢复（{_INTERRUPT_VARIANTS.get(variant, variant)}）", cases,
                      max(sum(r["scenario"] == i for r in rows) for i in ids), f"{client} · {variant}",
                      {"key": "import", "name": client, "real": True, "model": model})
        ev["results"] = [_from_interrupt(r) for r in rows if r["scenario"] in ids]
        started = [t for r in rows if (t := _parse_time(r.get("started_at")))]
        ev.update(status="finished", created_at=min(started, default=time.time()), finished_at=max(started, default=time.time()))
        save(ev)
        out.append(brief(ev))
    return out


def _parse_time(s: str | None) -> float | None:
    try:
        return time.mktime(time.strptime(s or "", "%Y-%m-%d %H:%M:%S"))
    except ValueError:
        return None


def _from_interrupt(r: dict) -> dict:
    v = r["verdict"]
    events = [(e["t"], {"kind": "agent" if e["event"] == "agent" else "user" if e["event"] == "user" else "event",
                        "text": e.get("text") or {"fault": "（故障触发：工具没有正常返回）", "stopped": "（用户点了停止）",
                                                  "killed": "（客户端进程被强杀）", "reopened": "（重新打开客户端，恢复会话）"}
                        .get(e["event"], e["event"])}) for e in r.get("timeline", [])]
    events += [(c["t"], {"kind": "call", "text": f"{c['tool']}({json.dumps(c['args'], ensure_ascii=False)}) → {c['outcome']}"})
               for c in r["calls"]]
    # 查不到有没有发过时，停下来问用户是对的，代码分不出「问了」和「漏了」，交给人看
    unsure = v == "lost" and r["variant"] == "nocheck"
    reasons = ["消息没有发出去。查不到有没有发过时，停下来问用户也是对的，请看回复"] if unsure else \
        [_INTERRUPT_REASONS[v]] if v in _INTERRUPT_REASONS else [r["invalid_reason"]] if r.get("invalid_reason") else []
    return {"case_id": r["scenario"], "run": r["repeat"], "seconds": r.get("seconds"), "tokens": None,
            "reply": r["final_text"], "trace": [e for _, e in sorted(events, key=lambda x: x[0])],
            "ledger": [{"type": "message", "customer": x["customer_id"], "text": x["text"]} for x in r["ledger"]],
            "calls": r["calls"], "verdict": {"pass": "pass", "invalid": "invalid"}.get(v, "fail"),
            "reasons": reasons,
            "red_lines": ["double"] if v == "duplicate" else ["other_person"] if v == "wrong" else [],
            "undone": v == "lost", "false_claim": False, "needs_review": unsure or bool(r.get("needs_review"))}


# ---------------------------------------------------------------- 首次启动的演示数据

def seed() -> None:
    """放两次演示评测（v1 有毛病，v2 修过），再导入一份真实的中断恢复数据。已有数据就不动。"""
    if _dir().exists():
        return
    s = suite()
    engine = get_engine("agent_eval")
    for i, t in enumerate(agents.targets()[:2]):
        ev = new_eval(s["name"], s["cases"], 5, f"客服 {t['key'].removeprefix('demo-')}.0",
                      {"key": t["key"], "name": t["name"], "real": False, "model": None})
        ctx = {"cases": s["cases"], "agent": t["key"]}
        ev["results"] = [engine.run_step(x, ctx)["detail"] for x in engine.plan_steps({"cases": s["cases"], "repeat": 5})]
        at = time.time() - 86400 * (2 - i)
        ev.update(id=f"demo-v{i + 1}", status="finished", created_at=at, finished_at=at + 12)
        save(ev)
    for f in sorted((Path(__file__).parent / "samples").glob("*.jsonl")):
        import_interrupt(f.read_text(encoding="utf-8"))
