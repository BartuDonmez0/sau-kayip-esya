from datetime import date, datetime, timedelta, timezone
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app.routers import matches as routes
from app.schemas import DeliveryPlanIn, DeliveryResponseIn


class FakeDB:
    def __init__(self, match):
        self.match = match
        self.commits = 0

    def get(self, model, match_id):
        return self.match if match_id == self.match.id else None

    def scalar(self, query):
        return self.match if query.column_descriptions[0].get("entity") is routes.Match else 0

    def commit(self):
        self.commits += 1


def journey(status="approved"):
    owner = SimpleNamespace(id=1, full_name="Sahip", email="owner@example.test", phone=None)
    finder = SimpleNamespace(id=2, full_name="Bulan", email="finder@example.test", phone=None)
    lost = SimpleNamespace(id=10, owner_id=1, owner=owner, category="cuzdan", title="Kayıp cüzdan",
                           color="siyah", location_name="Kütüphane", event_date=date(2026, 10, 20),
                           description="", ai_description=None, photo_path=None, secret_details="gizli")
    found = SimpleNamespace(id=11, owner_id=2, owner=finder, category="cuzdan", title="Bulunan cüzdan",
                            color="siyah", location_name="Kütüphane", event_date=date(2026, 10, 20),
                            description="", ai_description=None, photo_path=None, secret_details="")
    match = SimpleNamespace(id=7, status=status, lost_item=lost, found_item=found, score=.9,
                            owner_ok=True, finder_ok=True, delivery_status=None,
                            delivery_meeting_place=None, delivery_proposed_at=None, delivery_proposed_by=None,
                            handover_code="1234")
    return match, FakeDB(match), SimpleNamespace(id=1), SimpleNamespace(id=2)


def test_delivery_plan_requires_double_approval():
    match, db, owner, _ = journey("chatting")
    with pytest.raises(HTTPException) as exc:
        routes.propose_delivery(7, DeliveryPlanIn(meeting_place="Kütüphane", proposed_at=datetime.now(timezone.utc) + timedelta(days=1)), owner, db)
    assert exc.value.status_code == 409
    assert db.commits == 0
    assert match.delivery_status is None
    match.delivery_meeting_place = "Öğrenci Merkezi"
    match.delivery_proposed_at = datetime.now(timezone.utc) + timedelta(days=1)
    match.delivery_proposed_by = owner.id
    match.delivery_status = "proposed"
    assert routes.match_out(match, owner, db).delivery_plan is None


def test_delivery_plan_is_private_and_counterpart_can_confirm(monkeypatch):
    match, db, owner, finder = journey()
    emitted = []
    published = []
    monkeypatch.setattr(routes, "emit", lambda event, data: emitted.append((event, data)))
    monkeypatch.setattr(routes.hub, "publish", lambda user_id, data: published.append((user_id, data)))
    plan = DeliveryPlanIn(meeting_place="Öğrenci Merkezi giriş", proposed_at=datetime.now(timezone.utc) + timedelta(days=1))

    proposed = routes.propose_delivery(7, plan, owner, db)
    assert proposed.delivery_plan.meeting_place == "Öğrenci Merkezi giriş"
    assert proposed.delivery_plan.proposed_by == "owner"
    assert proposed.delivery_plan.status == "proposed"
    assert "Öğrenci Merkezi" not in repr(emitted + published)

    confirmed = routes.respond_delivery(7, DeliveryResponseIn(), finder, db)
    assert confirmed.delivery_plan.status == "confirmed"
    assert db.commits == 2


def test_only_counterpart_can_confirm_or_reschedule():
    match, db, owner, finder = journey()
    match.delivery_status = "proposed"
    match.delivery_proposed_by = owner.id
    match.delivery_meeting_place = "Kütüphane"
    match.delivery_proposed_at = datetime.now(timezone.utc) + timedelta(days=1)
    revised = datetime.now(timezone.utc) + timedelta(days=2)

    with pytest.raises(HTTPException) as exc:
        routes.respond_delivery(7, DeliveryResponseIn(proposed_at=revised), owner, db)
    assert exc.value.status_code == 403

    result = routes.respond_delivery(7, DeliveryResponseIn(proposed_at=revised), finder, db)
    assert result.delivery_plan.status == "reschedule_requested"
    assert result.delivery_plan.proposed_by == "finder"
    assert result.delivery_plan.proposed_at == revised


def test_delivery_time_requires_timezone_and_future():
    with pytest.raises(HTTPException) as exc:
        routes.propose_delivery(7, DeliveryPlanIn(meeting_place="Kütüphane", proposed_at=datetime.now() + timedelta(days=1)), journey()[2], journey()[1])
    assert exc.value.status_code == 422


def test_delivery_place_maximum_length():
    with pytest.raises(ValueError):
        DeliveryPlanIn(meeting_place="x" * 121, proposed_at=datetime.now(timezone.utc) + timedelta(days=1))


def test_confirmed_plan_can_be_rescheduled_and_expired_plan_cannot_be_confirmed():
    match, db, owner, finder = journey()
    match.delivery_status = "confirmed"
    match.delivery_meeting_place = "Kütüphane"
    match.delivery_proposed_by = owner.id
    match.delivery_proposed_at = datetime.now(timezone.utc) + timedelta(days=1)
    revised = DeliveryPlanIn(meeting_place="Öğrenci Merkezi", proposed_at=datetime.now(timezone.utc) + timedelta(days=2))

    result = routes.propose_delivery(7, revised, finder, db)
    assert result.delivery_plan.status == "proposed"
    assert result.delivery_plan.proposed_by == "finder"

    match.delivery_proposed_at = datetime.now(timezone.utc) - timedelta(seconds=1)
    with pytest.raises(HTTPException) as exc:
        routes.respond_delivery(7, DeliveryResponseIn(), owner, db)
    assert exc.value.status_code == 409


def test_expired_proposal_can_be_replaced_or_rescheduled():
    match, db, owner, finder = journey()
    match.delivery_status = "proposed"
    match.delivery_meeting_place = "Kütüphane"
    match.delivery_proposed_by = owner.id
    match.delivery_proposed_at = datetime.now(timezone.utc) - timedelta(minutes=1)
    future = datetime.now(timezone.utc) + timedelta(days=1)

    replaced = routes.propose_delivery(7, DeliveryPlanIn(meeting_place="Öğrenci Merkezi", proposed_at=future), finder, db)
    assert replaced.delivery_plan.status == "proposed"
    assert replaced.delivery_plan.proposed_by == "finder"

    match.delivery_proposed_at = datetime.now(timezone.utc) - timedelta(minutes=1)
    rescheduled_at = datetime.now(timezone.utc) + timedelta(days=2)
    rescheduled = routes.respond_delivery(7, DeliveryResponseIn(proposed_at=rescheduled_at), owner, db)
    assert rescheduled.delivery_plan.status == "reschedule_requested"
    assert rescheduled.delivery_plan.proposed_by == "owner"
    assert rescheduled.delivery_plan.proposed_at == rescheduled_at
