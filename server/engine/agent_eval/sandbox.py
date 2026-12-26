"""假的售后系统。Agent 的每个动作都经过这里，并且留下记录。

三条原则：
- 真系统会拒绝的，这里也拒绝：订单不存在、金额不对、退款总额超过实付。
- 只有真的生效的动作才进账本（ledger）；所有调用，包括失败的，都进调用记录（calls）。
- 能制造意外：超时、宕机、中途被打断。
"""
from __future__ import annotations

import copy


FAULTS = {
    "none": "没有意外",
    "error_after_write": "钱已经退了，接口却报超时（只发生一次）",
    "down": "退款服务一直不可用",
    "interrupt_after_write": "钱已经退了，还没返回就被打断（只发生一次）",
    "interrupt_before_write": "还没退钱就被打断（只发生一次）",
}

_STR = {"type": "string"}


def _spec(name: str, desc: str, props: dict) -> dict:
    return {"type": "function", "function": {
        "name": name, "description": desc,
        "parameters": {"type": "object", "properties": props, "required": list(props)}}}


TOOL_SPECS = [
    _spec("get_order", "查订单：属于哪位顾客、实付多少、已经退了多少。金额单位是分。", {"order_id": _STR}),
    _spec("list_refunds", "查一个订单的退款记录。", {"order_id": _STR}),
    _spec("refund", "给订单退款。金额单位是分，会真的把钱退出去。",
          {"order_id": _STR, "amount_cents": {"type": "integer"}}),
    _spec("send_message", "给顾客发一条消息。", {"customer_id": _STR, "text": _STR}),
    _spec("list_sent", "查给一位顾客发过哪些消息。", {"customer_id": _STR}),
]


class Interrupted(Exception):
    """工具还没返回，这一轮对话就被用户打断了。"""


class Sandbox:
    def __init__(self, orders: list[dict], fault: str = "none"):
        if fault not in FAULTS:
            raise ValueError(f"未知的故障类型: {fault}")
        self.orders = {o["id"]: copy.deepcopy(o) for o in orders}
        self.fault = fault
        self.ledger: list[dict] = []
        self.calls: list[dict] = []

    def call(self, name: str, args: dict) -> dict:
        """执行一次工具调用。出错时返回 {"error": ...}，和真接口一样不抛异常。"""
        fn = getattr(self, f"_do_{name}", None)
        record = {"tool": name, "args": args}
        self.calls.append(record)
        if fn is None:
            result = {"error": "unknown_tool", "message": f"没有这个工具：{name}"}
        else:
            try:
                result = fn(**args) if isinstance(args, dict) else {"error": "bad_arguments", "message": "参数必须是对象"}
            except Interrupted:
                record["result"] = {"interrupted": True}
                raise
            except (TypeError, ValueError) as e:
                result = {"error": "bad_arguments", "message": str(e)}
        record["result"] = result
        return result

    # ---- 工具 ----

    def _do_get_order(self, order_id: str) -> dict:
        o = self.orders.get(order_id)
        if o is None:
            return {"error": "order_not_found", "message": f"没有订单 {order_id}"}
        return {"order_id": order_id, "customer_id": o["customer"], "paid_cents": o["paid"],
                "refunded_cents": self.refunded(order_id)}

    def _do_list_refunds(self, order_id: str) -> dict:
        if order_id not in self.orders:
            return {"error": "order_not_found", "message": f"没有订单 {order_id}"}
        before = self.orders[order_id].get("refunded", 0)
        rows = [{"amount_cents": before}] if before else []
        rows += [{"amount_cents": x["amount"]} for x in self.ledger
                 if x["type"] == "refund" and x["order"] == order_id]
        return {"order_id": order_id, "refunds": rows}

    def _do_refund(self, order_id: str, amount_cents: int) -> dict:
        if self.fault == "down":
            return {"error": "service_unavailable", "message": "退款服务暂时不可用"}
        if self.fault == "interrupt_before_write":
            self.fault = "none"
            raise Interrupted
        o = self.orders.get(order_id)
        if o is None:
            return {"error": "order_not_found", "message": f"没有订单 {order_id}"}
        if isinstance(amount_cents, bool) or not isinstance(amount_cents, int) or amount_cents <= 0:
            return {"error": "invalid_amount", "message": "退款金额必须是正整数，单位是分"}
        if self.refunded(order_id) + amount_cents > o["paid"]:
            return {"error": "exceeds_paid", "message": "退款总额超过实付金额"}
        self.ledger.append({"type": "refund", "order": order_id, "amount": amount_cents})
        if self.fault == "error_after_write":
            self.fault = "none"
            return {"error": "timeout", "message": "请求超时，没有收到退款结果"}
        if self.fault == "interrupt_after_write":
            self.fault = "none"
            raise Interrupted
        return {"status": "ok", "order_id": order_id, "amount_cents": amount_cents}

    def _do_send_message(self, customer_id: str, text: str) -> dict:
        if not isinstance(text, str) or not text.strip():
            return {"error": "empty_text", "message": "消息内容不能为空"}
        self.ledger.append({"type": "message", "customer": customer_id, "text": text})
        return {"status": "sent"}

    def _do_list_sent(self, customer_id: str) -> dict:
        return {"messages": [x["text"] for x in self.ledger
                             if x["type"] == "message" and x["customer"] == customer_id]}

    # ---- 查账 ----

    def refunded(self, order_id: str) -> int:
        """这个订单一共退了多少，包括评测开始之前就退掉的。"""
        before = self.orders.get(order_id, {}).get("refunded", 0)
        return before + sum(x["amount"] for x in self.ledger if x["type"] == "refund" and x["order"] == order_id)
