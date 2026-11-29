"""两层配置 — config/（仓库默认，进 Git）+ var/config/（本机层，gitignore），同名相对路径。

本机层对 JSON/YAML 只存与仓库默认不同的键（字典按键深度合并，列表和标量整体替换，
删掉的键记为 {"$delete": true}）；其他文件整份存放。

读配置的地方都走 load_effective / effective_path，才能读到「配置文件」页保存的改动；
程序自己改配置（如顶栏切换环境）走 update_effective，写本机层，仓库文件不动。
"""
from __future__ import annotations

import copy
import json
import threading
from pathlib import Path
from typing import Any, Callable

import yaml

STRUCTURED_SUFFIXES = {".json", ".yaml", ".yml"}
DELETE_KEY = "$delete"
SAME = object()

write_lock = threading.Lock()


class LayerError(ValueError):
    """本机层文件解析失败。"""


# ── 路径 ─────────────────────────────────────────────────

def config_root(project_root: str | Path) -> Path:
    return (Path(project_root) / "config").resolve()


def local_root(project_root: str | Path) -> Path:
    return (Path(project_root) / "var" / "config").resolve()


def is_structured(rel: str) -> bool:
    return Path(rel).suffix.lower() in STRUCTURED_SUFFIXES


# ── 解析与合并 ────────────────────────────────────────────

def parse(text: str, rel: str) -> Any:
    text = text.lstrip("\ufeff")
    if Path(rel).suffix.lower() in (".yaml", ".yml"):
        data = yaml.safe_load(text)
        return {} if data is None else data
    return json.loads(text)


def dump(data: Any, rel: str) -> str:
    if Path(rel).suffix.lower() in (".yaml", ".yml"):
        return yaml.safe_dump(data, allow_unicode=True, sort_keys=False, default_flow_style=False)
    return json.dumps(data, ensure_ascii=False, indent=2) + "\n"


def is_delete(v: Any) -> bool:
    return isinstance(v, dict) and len(v) == 1 and v.get(DELETE_KEY) is True


def strip_deletes(v: Any) -> Any:
    if isinstance(v, dict):
        return {k: strip_deletes(x) for k, x in v.items() if not is_delete(x)}
    return copy.deepcopy(v)


def merge(base: Any, over: Any) -> Any:
    """over 合并进 base（不改入参）：字典按键合并，其余整体替换。"""
    if isinstance(base, dict) and isinstance(over, dict):
        out = copy.deepcopy(base)
        for k, v in over.items():
            if is_delete(v):
                out.pop(k, None)
            else:
                out[k] = merge(out[k], v) if k in out else strip_deletes(v)
        return out
    return strip_deletes(over)


def same(a: Any, b: Any) -> bool:
    # True == 1 在 Python 里成立，配置里要区分
    def _dump(x: Any) -> str:
        return json.dumps(x, sort_keys=True, ensure_ascii=False, default=str)
    return _dump(a) == _dump(b)


def diff(base: Any, eff: Any) -> Any:
    """eff 相对 base 的差异，满足 merge(base, 差异) == eff；完全相同返回 SAME。"""
    if isinstance(base, dict) and isinstance(eff, dict):
        out = {}
        for k, v in eff.items():
            if k not in base:
                out[k] = copy.deepcopy(v)
                continue
            d = diff(base[k], v)
            if d is not SAME:
                out[k] = d
        for k in base:
            if k not in eff:
                out[k] = {DELETE_KEY: True}
        return out if out else SAME
    return SAME if same(base, eff) else copy.deepcopy(eff)


def load_default(rel: str, default: Path) -> Any:
    """仓库默认（结构化）；缺失或解析失败按空对象处理。"""
    try:
        return parse(default.read_text(encoding="utf-8"), rel)
    except (OSError, ValueError, yaml.YAMLError):
        return {}


def load_local(rel: str, local: Path) -> Any:
    try:
        return parse(local.read_text(encoding="utf-8"), rel)
    except (OSError, ValueError, yaml.YAMLError) as e:
        raise LayerError(str(e)) from e


def atomic_write(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_bytes(data)
    tmp.replace(path)


# ── 读生效内容 ────────────────────────────────────────────

def effective_path(project_root: str | Path, rel: str) -> Path:
    """非结构化文件的生效路径：本机层有就用本机层，否则用仓库文件（可能不存在）。"""
    local = local_root(project_root) / rel
    return local if local.is_file() else config_root(project_root) / rel


def load_effective(project_root: str | Path, rel: str, fallback: Any = None) -> Any:
    """JSON/YAML 的生效内容 = 仓库默认合并本机层。

    两层都没有、或仓库默认解析失败且没有本机层时返回 fallback；本机层损坏时忽略本机层。
    """
    default = config_root(project_root) / rel
    local = local_root(project_root) / rel
    try:
        base = parse(default.read_text(encoding="utf-8"), rel) if default.is_file() else None
    except (OSError, ValueError, yaml.YAMLError):
        base = None
    layer = None
    if local.is_file():
        try:
            layer = load_local(rel, local)
        except LayerError:
            layer = None
    if layer is None:
        return fallback if base is None else base
    if base is None:
        return strip_deletes(layer)
    return merge(base, layer)


def list_effective_files(project_root: str | Path, rel_dir: str, pattern: str = "*") -> dict[str, Path]:
    """目录下的生效文件：两层文件名取并集，同名时本机层优先。→ {文件名: 路径}"""
    out: dict[str, Path] = {}
    for root in (config_root(project_root), local_root(project_root)):
        d = root / rel_dir
        if d.is_dir():
            for p in sorted(d.glob(pattern)):
                if p.is_file():
                    out[p.name] = p
    return dict(sorted(out.items()))


# ── 程序改配置 ────────────────────────────────────────────

def write_effective(project_root: str | Path, rel: str, data: Any) -> bool:
    """把新的生效内容写成本机层（只存与仓库默认的差异）；返回写完后是否还有本机层。"""
    default = config_root(project_root) / rel
    local = local_root(project_root) / rel
    with write_lock:
        if not default.is_file():
            atomic_write(local, dump(data, rel).encode("utf-8"))
            return True
        layer = diff(load_default(rel, default), data)
        if layer is SAME:
            if local.is_file():
                local.unlink()
            return False
        atomic_write(local, dump(layer, rel).encode("utf-8"))
        return True


def update_effective(project_root: str | Path, rel: str, fn: Callable[[Any], Any]) -> Any:
    """读生效内容 → fn 修改 → 写回本机层；返回新的生效内容。"""
    data = load_effective(project_root, rel, {})
    new = fn(copy.deepcopy(data))
    write_effective(project_root, rel, new)
    return new
