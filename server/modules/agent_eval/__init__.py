"""Agent 评测 API。

    GET    /api/agent-eval/suite                    用例集和版本号
    GET    /api/agent-eval/targets                  可选的被测对象
    GET    /api/agent-eval/runs                     历次评测（不带逐条结果）
    POST   /api/agent-eval/runs                     发起评测 {target, version, repeat, cases?, prompt?, model?}
    GET    /api/agent-eval/runs/<id>                一次评测的全部结果
    DELETE /api/agent-eval/runs/<id>                删除
    POST   /api/agent-eval/runs/<id>/cancel         中途停止，保留已经跑完的
    POST   /api/agent-eval/runs/<id>/review         人工复核 {case_id, run, verdict: pass|fail|null, note}
    GET    /api/agent-eval/compare?base=&cur=       两次评测对比
    POST   /api/agent-eval/import                   导入 agent-interrupt-eval 的 jsonl {text}
"""
from __future__ import annotations

from flask import Blueprint, jsonify, request, session

from server.engine.agent_eval import agents
from server.modules.tasks.service import get_scheduler

from . import service

bp = Blueprint("agent_eval", __name__, url_prefix="/api/agent-eval")

MAX_IMPORT = 5 * 1024 * 1024


@bp.errorhandler(ValueError)
def _bad_request(e):
    return jsonify({"error": str(e)}), 400


def _not_found():
    return jsonify({"error": "评测不存在"}), 404


@bp.route("/suite", methods=["GET"])
def get_suite():
    return jsonify(service.suite())


@bp.route("/targets", methods=["GET"])
def get_targets():
    return jsonify(agents.targets())


@bp.route("/runs", methods=["GET"])
def list_runs():
    return jsonify(service.list_evals())


@bp.route("/runs", methods=["POST"])
def start_run():
    d = request.get_json(force=True, silent=True) or {}
    repeat = d.get("repeat", 5)
    if isinstance(repeat, bool) or not isinstance(repeat, int):
        raise ValueError("重复次数必须是整数")
    r = service.start(str(d.get("target", "")), str(d.get("version", "")).strip()[:40], repeat,
                      d.get("cases"), d.get("prompt"), d.get("model"))
    return jsonify(r), 202


@bp.route("/runs/<eval_id>", methods=["GET"])
def get_run(eval_id: str):
    ev = service.load(eval_id)
    return jsonify(service.detail(ev)) if ev else _not_found()


@bp.route("/runs/<eval_id>", methods=["DELETE"])
def delete_run(eval_id: str):
    if service.load(eval_id) is None:
        return _not_found()
    if not service.delete(eval_id):
        return jsonify({"error": "还在运行，先停止再删除"}), 409
    return jsonify({"success": True})


@bp.route("/runs/<eval_id>/cancel", methods=["POST"])
def cancel_run(eval_id: str):
    ev = service.load(eval_id)
    if ev is None:
        return _not_found()
    r = get_scheduler().cancel(ev.get("task_id", ""))
    return jsonify(r), 200 if r["success"] else 409


@bp.route("/runs/<eval_id>/review", methods=["POST"])
def review_run(eval_id: str):
    d = request.get_json(force=True, silent=True) or {}
    ev = service.review(eval_id, str(d.get("case_id", "")), d.get("run"), d.get("verdict"),
                        str(d.get("note") or ""), session.get("user") or "")
    return jsonify(ev) if ev else _not_found()


@bp.route("/compare", methods=["GET"])
def compare_runs():
    base, cur = service.load(request.args.get("base", "")), service.load(request.args.get("cur", ""))
    return jsonify(service.compare(base, cur)) if base and cur else _not_found()


@bp.route("/import", methods=["POST"])
def import_runs():
    if (request.content_length or 0) > MAX_IMPORT:
        return jsonify({"error": "文件不能超过 5 MB"}), 413
    d = request.get_json(force=True, silent=True) or {}
    return jsonify(service.import_interrupt(str(d.get("text", ""))))
