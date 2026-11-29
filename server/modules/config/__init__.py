"""配置管理模块 — 浏览 / 编辑 / 上传 config/ 下的配置文件，改动写本机层 var/config/。

两层，同名相对路径：
  - config/       仓库默认（进 Git），本模块只读；
  - var/config/   本机层（gitignore），保存 / 上传都写这里。

  - 列表：仓库文件 + 本机层情况（本机已修改 / 本机层损坏 / 仓库里已没有的本机文件 / 改后需重启）；
  - 读取：view=effective 看生效内容（本机层优先），view=default 看仓库原文；
  - 保存 / 上传：JSON/YAML 只把与仓库默认不同的键写进本机层（字典按键深度合并，列表和标量整体替换，
    删掉的键记为 {"$delete": true}），生效内容是合并后重新生成的文本；其他文件整份写入本机层。
    写完与仓库默认一致时直接删掉本机层；
  - 恢复默认：删掉本机层。

安全：相对路径先规范化（拒绝 ../、绝对路径、盘符），再确认解析后仍在 config/ 和 var/config/ 内。
"""
from __future__ import annotations

import json
from pathlib import Path

import yaml
from flask import Blueprint, current_app, jsonify, request

from core.config_layers import (
    SAME as _SAME,
    LayerError,
    atomic_write as _atomic_write,
    diff as _diff,
    dump as _dump,
    load_default as _load_default,
    load_local as _load_local,
    merge as _merge,
    parse as _parse,
    write_lock as _lock,
)

bp = Blueprint("config", __name__, url_prefix="/api/config")

# 视为"文本可编辑"的后缀；其余（xlsx 等）仅列出、不提供文本编辑
TEXT_SUFFIXES = {".yaml", ".yml", ".json", ".pac", ".txt", ".ini", ".conf", ".env", ".md"}
STRUCTURED_SUFFIXES = {".json", ".yaml", ".yml"}
# 列表中隐藏的备份 / 临时文件后缀
HIDDEN_SUFFIXES = {".old", ".tmp"}
# 改了要重启服务才生效的文件（平台清单在启动时载入运行时）
RESTART_FILES = {"main/config.yaml", "platforms/platforms.json"}


# ── 路径 ─────────────────────────────────────────────────

def _config_root() -> Path:
    return (Path(current_app.config["PROJECT_ROOT"]) / "config").resolve()


def _local_root() -> Path:
    return (Path(current_app.config["PROJECT_ROOT"]) / "var" / "config").resolve()


def _norm_rel(raw: str) -> str | None:
    """统一成 a/b.json；空路径、含 ..、盘符或 : 的返回 None。"""
    r = str(raw or "").replace("\\", "/").strip().lstrip("/")
    parts = [p for p in r.split("/") if p not in ("", ".")]
    if not parts or any(p == ".." or ":" in p for p in parts):
        return None
    return "/".join(parts)


def _under(root: Path, rel: str) -> Path | None:
    target = (root / rel).resolve()
    try:
        target.relative_to(root)
    except ValueError:
        return None
    return target


def _resolve(raw: str) -> tuple[str, Path, Path] | None:
    """→ (相对路径, 仓库文件, 本机层文件)；路径非法或越界返回 None。"""
    rel = _norm_rel(raw)
    if rel is None:
        return None
    default, local = _under(_config_root(), rel), _under(_local_root(), rel)
    if default is None or local is None:
        return None
    return rel, default, local


def _suffix(rel: str) -> str:
    return Path(rel).suffix.lower()


def _is_text(rel: str) -> bool:
    return _suffix(rel) in TEXT_SUFFIXES


def _is_structured(rel: str) -> bool:
    return _suffix(rel) in STRUCTURED_SUFFIXES


# ── 解析与合并（实现在 core.config_layers，其他模块读生效内容也用它） ──

def _validate_syntax(rel: str, raw: str) -> str | None:
    """JSON/YAML 做语法校验，返回错误信息；通过返回 None。"""
    if not _is_structured(rel):
        return None
    try:
        _parse(raw, rel)
    except (yaml.YAMLError, json.JSONDecodeError) as e:
        return str(e)
    return None


def _is_broken(rel: str, local: Path) -> bool:
    if not _is_structured(rel):
        return False
    try:
        _load_local(rel, local)
    except LayerError:
        return True
    return False


# ── 读写 ─────────────────────────────────────────────────

def _read_text(rel: str, default: Path, local: Path, view: str) -> tuple[str, bool]:
    """→ (文本, 是否为合并后重新生成的文本)。"""
    if view == "default" or not local.is_file():
        return (default.read_text(encoding="utf-8") if default.is_file() else ""), False
    if not _is_structured(rel) or not default.is_file():
        return local.read_text(encoding="utf-8"), False
    try:
        layer = _load_local(rel, local)
    except LayerError:
        # 本机层损坏时按仓库默认显示，再保存会整份重写本机层
        return default.read_text(encoding="utf-8"), False
    return _dump(_merge(_load_default(rel, default), layer), rel), True


def _remove_local(local: Path) -> bool:
    if not local.is_file():
        return False
    local.unlink()
    return True


def _write_local_text(rel: str, default: Path, local: Path, text: str) -> bool:
    """把生效内容写成本机层；返回写完后是否还有本机层。"""
    with _lock:
        if not default.is_file():
            _atomic_write(local, text.encode("utf-8"))
            return True
        if _is_structured(rel):
            layer = _diff(_load_default(rel, default), _parse(text, rel))
            if layer is _SAME:
                _remove_local(local)
                return False
            _atomic_write(local, _dump(layer, rel).encode("utf-8"))
            return True
        if default.read_text(encoding="utf-8") == text.replace("\r\n", "\n"):
            _remove_local(local)
            return False
        _atomic_write(local, text.encode("utf-8"))
        return True


def _write_local_bytes(default: Path, local: Path, data: bytes) -> bool:
    with _lock:
        if default.is_file() and default.read_bytes() == data:
            _remove_local(local)
            return False
        _atomic_write(local, data)
        return True


def _note(rel: str, local: bool) -> str:
    if not local:
        return "与仓库默认一致，已去掉本机修改"
    return f"已保存到本机配置 var/config/{rel}" + ("，改动需重启服务" if rel in RESTART_FILES else "")


def _iter_files(root: Path):
    if not root.is_dir():
        return
    for p in sorted(root.rglob("*")):
        if p.is_file() and p.suffix.lower() not in HIDDEN_SUFFIXES and not p.name.startswith("."):
            yield p.relative_to(root).as_posix(), p


def _entry(rel: str, path: Path, *, local: bool, broken: bool, orphan: bool) -> dict:
    try:
        size = path.stat().st_size
    except OSError:
        size = 0
    return {
        "path": rel,
        "size": size,
        "editable": _is_text(rel),
        "suffix": _suffix(rel),
        "local": local,
        "broken": broken,
        "orphan": orphan,
        "restart": rel in RESTART_FILES,
    }


# ── 接口 ─────────────────────────────────────────────────

@bp.route("/files", methods=["GET"])
def list_files():
    """仓库文件 + 本机层情况；本机层里有、仓库里已没有的文件标 orphan。"""
    croot, lroot = _config_root(), _local_root()
    entries: dict[str, dict] = {}
    for rel, p in _iter_files(croot):
        lp = lroot / rel
        local = lp.is_file()
        entries[rel] = _entry(rel, p, local=local, broken=local and _is_broken(rel, lp), orphan=False)
    for rel, p in _iter_files(lroot):
        if rel not in entries:
            entries[rel] = _entry(rel, p, local=True, broken=False, orphan=True)
    return jsonify({
        "files": [entries[k] for k in sorted(entries)],
        "root": "config",
        "local_root": "var/config",
    })


@bp.route("/file", methods=["GET"])
def get_file():
    """读取单个配置文件文本。Query: ?path=<相对路径>&view=effective|default"""
    target = _resolve(request.args.get("path", ""))
    if target is None:
        return jsonify({"error": "非法路径"}), 400
    rel, default, local = target
    if not default.is_file() and not local.is_file():
        return jsonify({"error": "文件不存在"}), 404
    if not _is_text(rel):
        return jsonify({"error": "该文件类型不支持文本编辑", "editable": False}), 415
    view = "default" if request.args.get("view") == "default" else "effective"
    try:
        raw, regenerated = _read_text(rel, default, local, view)
    except (OSError, UnicodeDecodeError) as e:
        return jsonify({"error": f"读取失败: {e}"}), 500
    return jsonify({
        "path": rel,
        "raw": raw,
        "editable": True,
        "view": view,
        "local": local.is_file(),
        "has_default": default.is_file(),
        "regenerated": regenerated,
    })


@bp.route("/file", methods=["PUT"])
def save_file():
    """保存单个配置文件到本机层。Body: {"path": "<相对路径>", "raw": "<文本>"}"""
    data = request.get_json(force=True, silent=True) or {}
    raw = data.get("raw")
    if not isinstance(raw, str):
        return jsonify({"error": "raw 字段必填"}), 400
    target = _resolve(data.get("path", ""))
    if target is None:
        return jsonify({"error": "非法路径"}), 400
    rel, default, local = target
    if not default.is_file() and not local.is_file():
        return jsonify({"error": "文件不存在"}), 404
    if not _is_text(rel):
        return jsonify({"error": "该文件类型不支持文本编辑"}), 415
    err = _validate_syntax(rel, raw)
    if err:
        return jsonify({"success": False, "error": f"语法错误: {err}"}), 400
    try:
        has_local = _write_local_text(rel, default, local, raw)
    except (OSError, ValueError, yaml.YAMLError) as e:
        return jsonify({"success": False, "error": f"写入失败: {e}"}), 500
    return jsonify({"success": True, "path": rel, "local": has_local, "note": _note(rel, has_local)})


@bp.route("/reset", methods=["POST"])
def reset_file():
    """删掉本机层，恢复仓库默认。Body: {"path": "<相对路径>"}"""
    data = request.get_json(force=True, silent=True) or {}
    target = _resolve(data.get("path", ""))
    if target is None:
        return jsonify({"error": "非法路径"}), 400
    rel, default, local = target
    try:
        with _lock:
            removed = _remove_local(local)
    except OSError as e:
        return jsonify({"success": False, "error": f"删除本机层失败: {e}"}), 500
    if not removed:
        return jsonify({"success": True, "path": rel, "changed": False, "note": "本来就是仓库默认"})
    note = "已恢复仓库默认" if default.is_file() else "已删除本机文件"
    if rel in RESTART_FILES:
        note += "，改动需重启服务"
    return jsonify({"success": True, "path": rel, "changed": True, "note": note})


@bp.route("/upload", methods=["POST"])
def upload_file():
    """上传文件覆盖同名配置（写本机层，仓库文件不动）。

    multipart/form-data:
        file: 上传的文件，文件名须与目标一致
        path: 目标相对路径，须是已有的配置文件
    """
    if "file" not in request.files:
        return jsonify({"error": "缺少上传文件"}), 400
    upload = request.files["file"]
    target = _resolve(request.form.get("path", ""))
    if target is None:
        return jsonify({"error": "非法路径"}), 400
    rel, default, local = target

    name = rel.rsplit("/", 1)[-1]
    upload_name = (upload.filename or "").replace("\\", "/").split("/")[-1]
    if not upload_name:
        return jsonify({"error": "上传文件名为空"}), 400
    if upload_name != name:
        return jsonify({
            "success": False,
            "error": f"文件名不一致：上传的是「{upload_name}」，目标是「{name}」。请将上传文件改名为「{name}」后重试。",
        }), 400
    if not default.is_file() and not local.is_file():
        return jsonify({"success": False, "error": f"config/ 下不存在同名文件「{rel}」，只允许覆盖已有配置。"}), 400

    content = upload.read()
    try:
        if _is_text(rel):
            try:
                raw = content.decode("utf-8-sig")
            except UnicodeDecodeError:
                return jsonify({"success": False, "error": "文件不是 UTF-8 文本"}), 400
            err = _validate_syntax(rel, raw)
            if err:
                return jsonify({"success": False, "error": f"语法错误: {err}"}), 400
            has_local = _write_local_text(rel, default, local, raw)
        else:
            has_local = _write_local_bytes(default, local, content)
    except (OSError, ValueError, yaml.YAMLError) as e:
        return jsonify({"success": False, "error": f"覆盖失败: {e}"}), 500
    return jsonify({"success": True, "path": rel, "local": has_local, "note": _note(rel, has_local)})
