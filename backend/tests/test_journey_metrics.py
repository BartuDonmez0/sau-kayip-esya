import pytest
from pydantic import ValidationError
from sqlalchemy.dialects import postgresql

from app import journey


class FakeDB:
    def __init__(self):
        self.statements = []
        self.commits = 0

    def execute(self, statement):
        self.statements.append(statement)

    def commit(self):
        self.commits += 1


def test_journey_event_validation_bounds_and_identifier():
    valid = journey.JourneyEvent(session_id="sess_1234", kind="lost", event="submitted", elapsed_seconds=86400)
    assert valid.elapsed_seconds == 86400
    for bad in [
        {"session_id": "short", "kind": "lost", "event": "started"},
        {"session_id": "session/123", "kind": "lost", "event": "started"},
        {"session_id": "session_123", "kind": "lost", "event": "started", "elapsed_seconds": -1},
        {"session_id": "session_123", "kind": "found", "event": "submitted", "elapsed_seconds": 86401},
    ]:
        with pytest.raises(ValidationError):
            journey.JourneyEvent(**bad)


def test_started_event_duplicate_uses_unique_conflict_noop():
    db = FakeDB()
    user = type("User", (), {"id": 9})()
    body = journey.JourneyEvent(session_id="session_123", kind="found", event="started")

    journey.record_event(body, user, db)

    sql = str(db.statements[0].compile(dialect=postgresql.dialect()))
    assert "ON CONFLICT (user_id, session_id) DO NOTHING" in sql
    assert db.commits == 1


def test_duplicate_submission_only_fills_unsubmitted_session():
    db = FakeDB()
    user = type("User", (), {"id": 9})()
    body = journey.JourneyEvent(session_id="session_123", kind="lost", event="submitted", elapsed_seconds=42)

    journey.record_event(body, user, db)

    sql = str(db.statements[0].compile(dialect=postgresql.dialect()))
    assert "ON CONFLICT (user_id, session_id) DO UPDATE" in sql
    assert "journey_sessions.submitted_at IS NULL" in sql
    assert db.commits == 1
