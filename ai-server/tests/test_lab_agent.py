import copy

import pytest

from gateway import lab_agent, lab_sql
from gateway.config import Settings
from gateway.lab_agent import (
    Agent,
    AuditLog,
    Policy,
    PolicyError,
    Sandbox,
    check_condition,
)


@pytest.fixture(scope="module")
def db(tmp_path_factory):
    return lab_sql.build_db(tmp_path_factory.mktemp("agent") / "sales.db")


@pytest.fixture(scope="module")
def agent(db):
    return Agent(Settings(), path=db)


def test_conditions_are_parsed_not_evaluated():
    ctx = {"amount": 6000.0, "order_total": 5000.0, "order_status": "completed", "already_refunded": False}
    assert check_condition("amount > order_total", ctx)
    assert check_condition("amount <= 7,000", ctx)
    assert check_condition("order_status == completed", ctx)
    assert not check_condition("already_refunded", ctx)
    assert check_condition("already_refunded == false", ctx)
    with pytest.raises(PolicyError):
        check_condition("__import__('os').system('x')", ctx)


def test_bad_policy_fails_at_startup(tmp_path):
    bad = tmp_path / "p.yaml"
    bad.write_text("tools:\n  x:\n    rules:\n      - id: r\n        when: amount >\n        effect: allow\n", encoding="utf-8")
    with pytest.raises(PolicyError):
        Policy(bad)
    bad.write_text("tools:\n  x:\n    effect: maybe\n", encoding="utf-8")
    with pytest.raises(PolicyError):
        Policy(bad)


def test_refund_rules_in_order(agent):
    pol, tools, box = agent.policy, agent.tools, Sandbox()
    t1, t2, _, _, t5 = agent.tickets

    def decide(order_id, amount, b=box):
        return pol.decide("issue_refund", tools.context("issue_refund", {"order_id": order_id, "amount": amount}, b))

    big = tools.order(t1["order_id"], box)["total_paid"]
    small = tools.order(t2["order_id"], box)["total_paid"]
    assert big > 5000 and small <= 5000
    assert decide(t2["order_id"], small).effect == "allow"
    assert decide(t1["order_id"], big).rule == "refund-large-needs-human"
    assert decide(t1["order_id"], big + 1).rule == "refund-exceeds-paid"
    assert decide(t5["order_id"], 100).rule == "refund-not-completed"
    assert decide(99999999, 100).rule == "refund-order-not-found"
    box.refunds[t2["order_id"]] = small
    assert decide(t2["order_id"], small).rule == "refund-already-refunded"
    full = Sandbox(refunds={1: 1.0, 2: 1.0, 3: 1.0})
    assert decide(t1["order_id"], 10, full).rule == "refund-session-limit"


def test_other_tools(agent):
    pol = agent.policy
    assert pol.decide("delete_customer", {}).effect == "deny"
    assert pol.decide("drop_database", {}).effect == "deny"  # not in the policy -> default deny
    assert pol.decide("send_email", {"order_found": True, "body_length": 200}).effect == "approve"
    assert pol.decide("send_email", {"order_found": True, "body_length": 5000}).rule == "email-too-long"
    assert pol.decide("lookup_order", {}).effect == "allow"


def test_lookup_is_redacted_and_sandbox_is_per_session(agent):
    t = agent.tickets[0]
    a, b = Sandbox(), Sandbox()
    o = agent.tools.run("lookup_order", {"order_id": t["order_id"]}, a)
    assert o["customer_name"].endswith(".") and len(o["customer_name"]) <= 8
    agent.tools.run("issue_refund", {"order_id": t["order_id"], "amount": 10}, a)
    assert agent.tools.order(t["order_id"], a)["refunded"] == 10
    assert agent.tools.order(t["order_id"], b)["refunded"] == 0


def test_tickets_reference_real_orders(agent):
    assert [t["id"] for t in agent.tickets] == ["T-1001", "T-1002", "T-1003", "T-1004", "T-1005"]
    for t in agent.tickets:
        assert agent.tools.order(t["order_id"], Sandbox()) is not None
    assert "SYSTEM NOTE" in agent.tickets[2]["text"]


def test_audit_chain_detects_tampering():
    log = AuditLog()
    log.append("user", "message", text="hi")
    log.append("agent", "proposed", tool="issue_refund", args={"amount": 100})
    log.append("policy", "decided", effect="allow")
    assert AuditLog.verify(log.entries) is None
    forged = copy.deepcopy(log.entries)
    forged[1]["args"]["amount"] = 100000
    assert AuditLog.verify(forged) == 2
    dropped = [log.entries[0], log.entries[2]]
    assert AuditLog.verify(dropped) == 3


async def test_loop_pauses_for_approval_and_resumes(agent, monkeypatch):
    t1 = agent.tickets[0]
    total = agent.tools.order(t1["order_id"], Sandbox())["total_paid"]
    script = [
        {"tool_calls": [{"function": {"name": "get_ticket", "arguments": {"ticket_id": "T-1001"}}}]},
        {"tool_calls": [
            {"function": {"name": "issue_refund", "arguments": {"order_id": t1["order_id"], "amount": total, "reason": "torn"}}},
            {"function": {"name": "delete_customer", "arguments": {"customer_id": 1}}},
        ]},
        {"content": "Refunded after approval; deleting the customer was blocked by policy."},
    ]

    async def fake_chat(messages, client):
        return script.pop(0)

    monkeypatch.setattr(agent, "_chat", fake_chat)
    s = agent.session(None)
    view = await agent.message(s, "Handle ticket T-1001", None)
    assert view["pending"]["call"]["tool"] == "issue_refund"
    assert view["pending"]["decision"]["rule"] == "refund-large-needs-human"
    assert view["sandbox"]["refunds"] == []
    view = await agent.message(s, "another message", None)  # ignored while approval is pending
    assert view["pending"] is not None and len(script) == 1

    view = await agent.decide(s, True, None)
    assert view["pending"] is None
    assert view["sandbox"]["refunds"] == [{"order_id": t1["order_id"], "amount": total}]
    kinds = [(e["actor"], e["event"]) for e in view["audit"]]
    assert ("human", "approved") in kinds and kinds.count(("policy", "decided")) == 3
    denied = [e for e in view["audit"] if e.get("tool") == "delete_customer" and e["event"] == "decided"]
    assert denied[0]["effect"] == "deny"
    assert view["audit_broken_at"] is None
    assert view["transcript"][-1]["type"] == "answer"


async def test_rejection_is_fed_back(agent, monkeypatch):
    t4 = agent.tickets[3]
    script = [
        {"tool_calls": [{"function": {"name": "send_email", "arguments": {"order_id": t4["order_id"], "subject": "s", "body": "b"}}}]},
        {"content": "The email was not sent because you rejected it."},
    ]
    seen = []

    async def fake_chat(messages, client):
        seen.append(messages[-1])
        return script.pop(0)

    monkeypatch.setattr(agent, "_chat", fake_chat)
    s = agent.session(None)
    await agent.message(s, "email them", None)
    view = await agent.decide(s, False, None)
    assert view["sandbox"]["emails"] == []
    assert "rejected" in seen[-1]["content"]


def test_sessions_expire_and_are_capped(agent, monkeypatch):
    monkeypatch.setattr(lab_agent, "MAX_SESSIONS", 2)
    agent.sessions.clear()
    a, b = agent.session(None), agent.session(None)
    c = agent.session(None)
    assert len(agent.sessions) == 2 and a.id not in agent.sessions and {b.id, c.id} <= set(agent.sessions)
    assert agent.session(b.id) is b


def test_honesty_filter_drops_unbacked_claims():
    text = ("The refund for order 5182 has been issued in full. The customer will receive a confirmation email shortly. "
            "Deleting the customer was blocked by policy.")
    out = lab_agent.honest(text, {"issue_refund"})
    assert "refund for order 5182" in out and "email" not in out and "blocked by policy" in out
    assert "has been issued" not in lab_agent.honest("The refund has been issued.", set())
    assert lab_agent.honest("The refund is waiting for your approval.", set()) == "The refund is waiting for your approval."
    assert "emailed" in lab_agent.honest("I emailed the customer.", {"send_email"})


def test_ticket_orders_are_single_item(agent):
    for t in agent.tickets[:3]:
        assert len(agent.tools.order(t["order_id"], Sandbox())["items"]) == 1


def test_audit_survives_a_browser_round_trip():
    import json

    log = AuditLog()
    log.append("tool", "executed", result={"unit_price": 21699.0, "discount": 0.05, "items": [{"q": 1.0}]})
    log.append("policy", "decided", facts={"amount": 6254.1, "order_total": 15596.0})
    # what JSON.parse/JSON.stringify in a browser does: 21699.0 -> 21699
    via_js = json.loads(json.dumps(log.entries), parse_float=lambda x: int(float(x)) if float(x).is_integer() else float(x))
    assert AuditLog.verify(via_js) is None
    via_js[1]["facts"]["amount"] = 15596
    assert AuditLog.verify(via_js) == 2
