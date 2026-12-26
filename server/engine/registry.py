"""引擎注册：create_app 初始化时按配置选择默认引擎，其他引擎按 kind 取用。"""
from __future__ import annotations

from .agent_eval import AgentEvalEngine
from .base import Engine
from .demo_engine import DemoEngine

_engine: Engine | None = None
_agent_eval = AgentEvalEngine()


def init_engine(engine_config) -> None:
    """按 EngineConfig 初始化默认引擎，用例执行、定时任务等都用它（内置 demo 一种实现）。"""
    global _engine
    kind = getattr(engine_config, "kind", "demo")
    if kind == "demo":
        _engine = DemoEngine(
            task_duration_min=engine_config.task_duration_min,
            task_duration_max=engine_config.task_duration_max,
            fail_rate=engine_config.fail_rate,
        )
    else:
        # 接入真实引擎的扩展点：按 kind 分发到自定义实现
        raise ValueError(f"未知的引擎类型: {kind}")


def get_engine(kind: str | None = None) -> Engine:
    """不传 kind 取默认引擎；"agent_eval" 取 Agent 评测引擎，它不受 engine.kind 影响。"""
    if kind == "agent_eval":
        return _agent_eval
    if kind is not None:
        raise ValueError(f"未知的引擎类型: {kind}")
    if _engine is None:
        raise RuntimeError("引擎未初始化，请先调用 init_engine()")
    return _engine
