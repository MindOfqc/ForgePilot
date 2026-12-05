import base64
import re
from io import BytesIO
import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.routes import accounts
from app.core.config import settings
from app.db.accounts import Account, AccountProfile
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
    with accounts.SessionLocal() as db:
        target = db.get(accounts.SliderChallenge, challenge["id"]).target
    return client.post("/api/account/login", json={"email": email, "password": password, "challenge_id": challenge["id"], "position": target}), challenge


def test_challenge_returns_background_and_jigsaw_piece(context):
    client, sessions, _ = context
    response = client.post("/api/account/challenge")
    assert response.status_code == 200
    challenge = response.json()
    assert set(challenge) == {"id", "image", "piece"}

    background_bytes = base64.b64decode(challenge["image"].split(",", 1)[1])
    piece_bytes = base64.b64decode(challenge["piece"].split(",", 1)[1])
    with Image.open(BytesIO(background_bytes)) as background:
        assert background.size == (360, 144)
        assert background.format == "PNG"
    with Image.open(BytesIO(piece_bytes)) as piece:
        assert piece.size == (46, 46)
        assert piece.mode == "RGBA"

    with sessions() as db:
        assert 78 <= db.get(accounts.SliderChallenge, challenge["id"]).target <= 260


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


def test_profile_save_avatar_and_room_history(context):
    client, sessions, _ = context
    with sessions() as db:
        db.add(Account(email="student@qq.com", password_hash=hash_password("password1"), is_admin=False))
        db.commit()
    assert login(client, "student@qq.com", "password1")[0].status_code == 200
    assert client.get("/api/account/me").json()["name"] == "student"

    with client.websocket_connect("/api/account/room/ws", headers={"origin": "http://localhost:3000"}) as socket:
        socket.send_json({"content": "修改资料前的消息", "kind": "chat"})
        old_message = socket.receive_json()

    image = BytesIO()
    Image.new("RGB", (80, 60), "#ffcc66").save(image, format="JPEG")
    result = client.post("/api/account/profile", data={"name": "  开发者小林  ", "bio": "喜欢构建工具"}, files={"avatar": ("portrait.jpg", image.getvalue(), "image/jpeg")})
    assert result.status_code == 200
    profile = result.json()
    assert profile["name"] == "开发者小林" and profile["bio"] == "喜欢构建工具"
    assert profile["email"] == "student@qq.com" and profile["avatar_url"]
    avatar = client.get(profile["avatar_url"])
    assert avatar.status_code == 200 and avatar.headers["content-type"] == "image/png"
    with Image.open(BytesIO(avatar.content)) as stored:
        assert stored.size == (384, 384) and stored.format == "PNG"
    assert TestClient(client.app).get(profile["avatar_url"]).status_code == 401
    history = client.get("/api/account/room/messages").json()
    assert history[0]["id"] == old_message["id"]
    assert history[0]["account_id"] == profile["id"] and history[0]["name"] == profile["name"]
    assert history[0]["avatar_url"] == profile["avatar_url"]

    assert client.post("/api/account/logout").status_code == 200
    assert login(client, "student@qq.com", "password1")[0].json()["avatar_url"] == profile["avatar_url"]
    removed = client.post("/api/account/profile", data={"name": "小林", "bio": "", "remove_avatar": "true"})
    assert removed.status_code == 200 and removed.json()["avatar_url"] is None
    assert client.get(profile["avatar_url"]).status_code == 404


def test_profile_rejects_invalid_upload_without_changing_saved_data(context):
    client, sessions, _ = context
    with sessions() as db:
        db.add(Account(email="student@qq.com", password_hash=hash_password("password1"), is_admin=False))
        db.commit()
    assert login(client, "student@qq.com", "password1")[0].status_code == 200
    assert client.post("/api/account/profile", data={"name": "原昵称", "bio": "原简介"}).status_code == 200
    invalid = client.post("/api/account/profile", data={"name": "新昵称", "bio": "新简介"}, files={"avatar": ("fake.png", b"not an image", "image/png")})
    assert invalid.status_code == 400
    oversized = client.post("/api/account/profile", data={"name": "新昵称"}, files={"avatar": ("large.png", b"x" * (accounts.MAX_AVATAR_BYTES + 1), "image/png")})
    assert oversized.status_code == 413
    assert client.post("/api/account/profile", data={"name": "   "}).status_code == 400
    current = client.get("/api/account/me").json()
    assert current["name"] == "原昵称" and current["bio"] == "原简介" and current["avatar_url"] is None


def test_profile_update_broadcasts_to_room(context):
    first, sessions, _ = context
    second = TestClient(first.app)
    with sessions() as db:
        db.add_all([Account(email="one@qq.com", password_hash=hash_password("password1"), is_admin=False), Account(email="two@qq.com", password_hash=hash_password("password2"), is_admin=False)])
        db.commit()
    assert login(first, "one@qq.com", "password1")[0].status_code == 200
    assert login(second, "two@qq.com", "password2")[0].status_code == 200
    with first.websocket_connect("/api/account/room/ws", headers={"origin": "http://localhost:3000"}) as one:
        with second.websocket_connect("/api/account/room/ws", headers={"origin": "http://localhost:3000"}) as two:
            saved = first.post("/api/account/profile", data={"name": "新的昵称"})
            assert saved.status_code == 200
            for event in (one.receive_json(), two.receive_json()):
                assert event == {"type": "profile_updated", "account_id": saved.json()["id"], "name": "新的昵称", "avatar_url": None}


def test_profile_updates_only_the_signed_in_account(context):
    first, sessions, _ = context
    second = TestClient(first.app)
    with sessions() as db:
        db.add_all([Account(email="one@qq.com", password_hash=hash_password("password1"), is_admin=False), Account(email="two@qq.com", password_hash=hash_password("password2"), is_admin=False)])
        db.commit()
    assert TestClient(first.app).post("/api/account/profile", data={"name": "未登录"}).status_code == 401
    assert login(first, "one@qq.com", "password1")[0].status_code == 200
    assert login(second, "two@qq.com", "password2")[0].status_code == 200
    one = first.post("/api/account/profile", data={"name": "第一位用户"}).json()
    two = second.post("/api/account/profile", data={"name": "第二位用户", "account_id": one["id"]}).json()
    assert two["id"] != one["id"] and two["name"] == "第二位用户"
    assert first.get("/api/account/me").json()["name"] == "第一位用户"


def test_profile_table_can_be_added_to_existing_accounts():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Account.__table__.create(engine)
    sessions = sessionmaker(bind=engine)
    with sessions() as db:
        account = Account(email="existing@qq.com", password_hash="existing-hash", is_admin=False)
        db.add(account)
        db.commit()
        account_id = account.id
    Base.metadata.create_all(engine)
    with sessions() as db:
        assert db.get(Account, account_id).email == "existing@qq.com"
        assert db.get(AccountProfile, account_id) is None
