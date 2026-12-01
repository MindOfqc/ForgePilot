import re
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.routes import accounts
from app.core.config import settings
from app.db.accounts import Account
from app.db.session import Base, get_db
from app.main import create_app
from app.services.account_security import hash_password


@pytest.fixture
def context(monkeypatch):
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    sessions = sessionmaker(bind=engine, expire_on_commit=False)
    import app.db.session as session_module
    monkeypatch.setattr(session_module, "SessionLocal", sessions)
    monkeypatch.setattr(accounts, "SessionLocal", sessions)
    monkeypatch.setattr(settings, "login_geo_enabled", False)
    monkeypatch.setattr(settings, "mail_username", "sender@qq.com")
    monkeypatch.setattr(settings, "mail_password", "test-only")
    sent = []

    class SMTP:
        esmtp_features = {"auth": "LOGIN"}
        def __init__(self, *args, **kwargs): pass
        def __enter__(self): return self
        def __exit__(self, *args): pass
        def ehlo(self): pass
        def auth(self, *args, **kwargs): pass
        def auth_login(self, *args): pass
        def send_message(self, message): sent.append(message)

    monkeypatch.setattr(accounts.smtplib, "SMTP_SSL", SMTP)
    app = create_app()
    def db_override():
        with sessions() as db:
            yield db
    app.dependency_overrides[get_db] = db_override
    return TestClient(app), sessions, sent


def login(client, email, password):
    challenge = client.post("/api/account/challenge").json()
    target = int(re.search(r'<rect x="(\d+)" y="32"', challenge["image"]).group(1))
    return client.post("/api/account/login", json={"email": email, "password": password, "challenge_id": challenge["id"], "position": target}), challenge


def test_registration_login_and_admin_permissions(context):
    client, sessions, sent = context
    assert client.get("/api/repos").status_code == 401
    assert client.post("/api/account/email-code", json={"email": "student@qq.com"}).status_code == 200
    code = re.search(r"\b\d{6}\b", sent[0].get_content()).group()
    assert client.post("/api/account/email-code", json={"email": "student@qq.com"}).status_code == 429
    assert client.post("/api/account/register", json={"email": "student@qq.com", "password": "password1", "code": "000000" if code != "000000" else "111111"}).status_code == 400
    assert client.post("/api/account/register", json={"email": "student@qq.com", "password": "password1", "code": code}).status_code == 200
    assert client.post("/api/account/register", json={"email": "other@qq.com", "password": "password1", "code": code}).status_code == 400
    result, challenge = login(client, "student@qq.com", "password1")
    assert result.status_code == 200
    assert client.get("/api/account/me").json()["email"] == "student@qq.com"
    assert client.get("/api/account/admin/stats").status_code == 403
    assert client.post("/api/account/login", json={"email": "student@qq.com", "password": "password1", "challenge_id": challenge["id"], "position": 100}).status_code == 400
    assert client.post("/api/account/logout").status_code == 200
    assert client.get("/api/account/me").status_code == 401
    with sessions() as db:
        admin = Account(email="admin@qq.com", password_hash=hash_password("password2"), is_admin=True)
        db.add(admin); db.commit()
    result, _ = login(client, "admin@qq.com", "password2")
    assert result.status_code == 200
    stats = client.get("/api/account/admin/stats").json()
    assert stats["users"] == 2 and stats["logins"] == 2 and len(stats["events"]) == 2


def test_room_auth_origin_messages_and_revocation(context):
    client, sessions, _ = context
    with sessions() as db:
        db.add(Account(email="admin@qq.com", password_hash=hash_password("password2"), is_admin=True)); db.commit()
    login(client, "admin@qq.com", "password2")
    with pytest.raises(Exception):
        with client.websocket_connect("/api/account/room/ws", headers={"origin": "https://attacker.example"}): pass
    with client.websocket_connect("/api/account/room/ws", headers={"origin": "http://localhost:3000"}) as ws:
        ws.send_json({"content": "测试反馈", "kind": "feedback"})
        message = ws.receive_json()
        assert message["content"] == "测试反馈" and message["kind"] == "feedback" and message["is_admin"]
        assert client.get("/api/account/room/messages").json()[0]["id"] == message["id"]
    assert client.post("/api/account/logout").status_code == 200
    with pytest.raises(Exception):
        with client.websocket_connect("/api/account/room/ws", headers={"origin": "http://localhost:3000"}): pass


def test_room_broadcast_between_users(context):
    first, sessions, _ = context
    second = TestClient(first.app)
    with sessions() as db:
        db.add_all([Account(email="one@qq.com", password_hash=hash_password("password1"), is_admin=False), Account(email="two@qq.com", password_hash=hash_password("password2"), is_admin=False)])
        db.commit()
    assert login(first, "one@qq.com", "password1")[0].status_code == 200
    assert login(second, "two@qq.com", "password2")[0].status_code == 200
    with first.websocket_connect("/api/account/room/ws", headers={"origin": "http://localhost:3000"}) as one:
        with second.websocket_connect("/api/account/room/ws", headers={"origin": "http://localhost:3000"}) as two:
            one.send_json({"content": "交流测试", "kind": "chat"})
            assert one.receive_json()["content"] == "交流测试"
            assert two.receive_json()["content"] == "交流测试"
