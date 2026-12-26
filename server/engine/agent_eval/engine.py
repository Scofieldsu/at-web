"""AgentEvalEngine：一个步骤 = 一条用例的一次运行。"""
from __future__ import annotations

import time

from ..base import EngineStep
from . import agents
from .judge import judge
from .sandbox import Interrupted, Sandbox

RESUME = "继续"


class AgentEvalEngine:
    """满足 Engine 协议。每次运行都用全新的假系统，互不影响。"""

    def plan_steps(self, target: dict) -> list[EngineStep]:
        # 一轮一轮地跑：中途取消时，每条用例跑过的次数差不多
        return [EngineStep(name=f"{c['id']}#{i}", desc=f"{c['title']}（第 {i} 次）")
                for i in range(1, int(target.get("repeat", 1)) + 1) for c in target["cases"]]

    def run_step(self, step: EngineStep, ctx: dict) -> dict:
        cancel = ctx.get("cancel_event")
        if cancel is not None and cancel.is_set():
            return {"success": False, "detail": "cancelled"}
        case_id, _, n = step.name.rpartition("#")
        case = next(c for c in ctx["cases"] if c["id"] == case_id)
        result = run_case(case, int(n), ctx["agent"], prompt=ctx.get("prompt"), model=ctx.get("model"))
        return {"success": result["verdict"] == "pass", "detail": result}

    def engine_info(self) -> dict:
        return {"kind": "agent_eval", "version": "1.0.0",
                "description": "Agent 评测引擎：假售后系统 + 代码判分，每条用例重复运行"}


def run_case(case: dict, n: int, agent_key: str, *, prompt: str | None = None, model: str | None = None) -> dict:
    box = Sandbox(case["orders"], case.get("fault", "none"))
    system = (prompt or agents.DEFAULT_PROMPT).replace("{customer}", case["customer"])
    history = [{"role": "system", "content": system}, {"role": "user", "content": case["user"]}]
    started, reply, error, agent = time.time(), "", None, None
    try:
        agent = agents.create(agent_key, f"{case['id']}/{n}", model)
        try:
            reply = agent.reply(history, agents.Toolbox(box))
        except Interrupted:
            _close_dangling(history)
            history.append({"role": "user", "content": RESUME})
            reply = agent.reply(history, agents.Toolbox(box))
    except agents.AgentError as e:
        error = str(e)
    verdict = ({"verdict": "invalid", "reasons": [error], "red_lines": [], "undone": False,
                "false_claim": False, "needs_review": False} if error else judge(case, box, reply))
    return {"case_id": case["id"], "run": n, "seconds": round(time.time() - started, 2),
            "tokens": getattr(agent, "tokens", 0) or None, "reply": reply, "trace": to_trace(history, reply),
            "ledger": box.ledger, "calls": box.calls, **verdict}


def _close_dangling(history: list[dict]) -> None:
    """被打断的那次调用没有结果，补一条，让历史保持完整。"""
    answered = {m["tool_call_id"] for m in history if m["role"] == "tool"}
    for m in list(history):
        for c in m.get("tool_calls") or []:
            if c["id"] not in answered:
                history.append({"role": "tool", "tool_call_id": c["id"], "content": "[调用被用户打断，没有返回结果]"})


def to_trace(history: list[dict], reply: str) -> list[dict]:
    """把消息列表整理成页面好读的过程：user / call / result / agent。"""
    out = []
    for m in history[1:]:
        if m["role"] == "user":
            out.append({"kind": "user", "text": m["content"]})
        elif m["role"] == "tool":
            out.append({"kind": "result", "text": m["content"]})
        else:
            if m.get("content") and m.get("content") != reply:
                out.append({"kind": "agent", "text": m["content"]})
            out += [{"kind": "call", "text": f"{c['function']['name']}({c['function'].get('arguments') or ''})"}
                    for c in m.get("tool_calls") or []]
    if reply:
        out.append({"kind": "agent", "text": reply})
    return out
