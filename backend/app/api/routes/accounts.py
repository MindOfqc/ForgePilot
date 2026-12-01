"""Account registration, sessions, login statistics, and the community room."""
import ipaddress
import secrets
import smtplib
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, Response, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field
from sqlalchemy import delete, func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.accounts import Account, AccountRateLimit, AccountSession, EmailCode, LoginEvent, RoomMessage, SliderChallenge
from app.db.session import SessionLocal, get_db
from app.services.account_security import hash_password, verify_password, new_session_token, hash_session_token

router = APIRouter()
COOKIE = "forgepilot_session"
connections: set[WebSocket] = set()


def now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def current_account(token: str | None, db: Session) -> Account | None:
    if not token:
        return None
    session = db.query(AccountSession).filter(AccountSession.token_hash == hash_session_token(token), AccountSession.expires_at > now()).first()
    return db.get(Account, session.account_id) if session else None


def require_account(request: Request, db: Session = Depends(get_db)) -> Account:
    account = current_account(request.cookies.get(COOKIE), db)
    if not account:
        raise HTTPException(401, "请先登录")
    return account


def require_admin(account: Account = Depends(require_account)) -> Account:
    if not account.is_admin:
        raise HTTPException(403, "仅管理员可查看")
    return account


def public_account(account: Account) -> dict:
    return {"id": str(account.id), "name": account.email.split("@")[0], "email": account.email, "is_admin": account.is_admin}


def rate_limit(db: Session, request: Request, action: str, limit: int, minutes: int = 10):
    import hashlib
    ip = request.client.host if request.client else "unknown"
    key = action + ":" + hashlib.sha256(ip.encode()).hexdigest()
    row = db.query(AccountRateLimit).filter_by(key=key).with_for_update().first()
    if not row:
        row = AccountRateLimit(key=key, count=0, window_start=now())
        db.add(row)
    if row.window_start < now() - timedelta(minutes=minutes):
        row.count, row.window_start = 0, now()
    row.count += 1
    db.commit()
    if row.count > limit:
        raise HTTPException(429, "操作过于频繁，请稍后重试")


def email_address(value: str) -> str:
    import re
    value = value.strip().lower()
    if not re.fullmatch(r"[a-z0-9][a-z0-9._+-]{0,63}@qq\.com", value):
        raise HTTPException(400, "请输入有效的 QQ 邮箱")
    return value


class EmailInput(BaseModel):
    email: str = Field(max_length=320)


class RegisterInput(EmailInput):
    password: str = Field(min_length=8, max_length=128)
    code: str = Field(min_length=6, max_length=6)


class LoginInput(EmailInput):
    password: str = Field(min_length=1, max_length=128)
    challenge_id: str = Field(max_length=64)
    position: int = Field(ge=0, le=260)


@router.post("/email-code")
def email_code(payload: EmailInput, request: Request, db: Session = Depends(get_db)):
    rate_limit(db, request, "mail", 10)
    email = email_address(payload.email)
    if db.query(Account).filter_by(email=email).first():
        raise HTTPException(409, "邮箱已注册")
    row = db.get(EmailCode, email)
    if row and row.sent_at > now() - timedelta(seconds=60):
        raise HTTPException(429, "请等待 60 秒后再发送")
    if not settings.mail_username or not settings.mail_password:
        raise HTTPException(503, "邮箱服务未配置")
    code = f"{secrets.randbelow(1000000):06d}"
    message = EmailMessage()
    message["Subject"] = "ForgePilot 注册验证码"
    message["From"] = settings.mail_from or settings.mail_username
    message["To"] = email
    message.set_content(f"您的 ForgePilot 注册验证码是 {code}，10 分钟内有效。请勿转发。")
    try:
        factory = smtplib.SMTP_SSL if settings.mail_use_ssl else smtplib.SMTP
        with factory(settings.mail_host, settings.mail_port, timeout=10) as smtp:
            if not settings.mail_use_ssl:
                smtp.starttls()
            smtp.ehlo()
            if "LOGIN" in smtp.esmtp_features.get("auth", "").upper().split():
                smtp.user, smtp.password = settings.mail_username, settings.mail_password
                smtp.auth("LOGIN", smtp.auth_login, initial_response_ok=False)
            else:
                smtp.login(settings.mail_username, settings.mail_password)
            smtp.send_message(message)
    except (OSError, smtplib.SMTPException):
        raise HTTPException(503, "验证码发送失败，请稍后重试") from None
    if not row:
        row = EmailCode(email=email, code_hash="", expires_at=now(), sent_at=now())
        db.add(row)
    row.code_hash, row.expires_at, row.sent_at, row.attempts = hash_password(code), now() + timedelta(minutes=10), now(), 0
    db.commit()
    return {"message": "验证码已发送"}


@router.post("/register")
def register(payload: RegisterInput, db: Session = Depends(get_db)):
    email = email_address(payload.email)
    row = db.get(EmailCode, email)
    if not row or row.expires_at < now() or row.attempts >= 5:
        raise HTTPException(400, "验证码无效或已过期")
    row.attempts += 1
    if not verify_password(payload.code, row.code_hash):
        db.commit()
        raise HTTPException(400, "验证码无效或已过期")
    db.delete(row)
    db.add(Account(email=email, password_hash=hash_password(payload.password), is_admin=False))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "邮箱已注册") from None
    return {"message": "注册成功，请登录"}


@router.post("/challenge")
def challenge(request: Request, db: Session = Depends(get_db)):
    rate_limit(db, request, "challenge", 60)
    db.query(SliderChallenge).filter(SliderChallenge.expires_at < now()).delete()
    target = secrets.randbelow(170) + 70
    challenge_id = secrets.token_urlsafe(24)
    db.add(SliderChallenge(id=challenge_id, target=target, expires_at=now() + timedelta(minutes=3)))
    db.commit()
    # The image gives the user the visual target without exposing its value as a separate field.
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="300" height="90"><rect width="300" height="90" fill="#d9e9df"/><path d="M0 75 Q50 18 100 62 T200 42 T300 60 V90 H0" fill="#95c4a9"/><circle cx="45" cy="20" r="12" fill="#f5d88f"/><rect x="{target}" y="32" width="28" height="28" rx="5" fill="#426b57" stroke="white" stroke-width="3"/></svg>'
    return {"id": challenge_id, "image": svg}


@router.post("/login")
async def login(payload: LoginInput, request: Request, response: Response, db: Session = Depends(get_db)):
    rate_limit(db, request, "login", 20)
    email = email_address(payload.email)
    item = db.execute(delete(SliderChallenge).where(SliderChallenge.id == payload.challenge_id).returning(SliderChallenge.target, SliderChallenge.expires_at)).first()
    if not item:
        raise HTTPException(400, "验证已失效，请重试")
    valid = item.expires_at > now() and abs(item.target - payload.position) <= 5
    db.commit()
    if not valid:
        raise HTTPException(400, "滑块位置不正确，请重试")
    account = db.query(Account).filter_by(email=email).first()
    if not account or not verify_password(payload.password, account.password_hash):
        raise HTTPException(401, "账号或密码错误")
    token = new_session_token()
    db.add(AccountSession(account_id=account.id, token_hash=hash_session_token(token), expires_at=now() + timedelta(days=7)))
    ip = request.client.host if request.client else None
    location = "未知"
    try:
        if ip and not ipaddress.ip_address(ip).is_global:
            location = "本地或内网"
        elif ip and settings.login_geo_enabled:
            async with httpx.AsyncClient(timeout=3) as client:
                data = (await client.get(f"https://ipwho.is/{ip}")).json()
                if data.get("success"):
                    location = " ".join(str(data.get(k) or "") for k in ("country", "region", "city")).strip() or "未知"
    except (ValueError, httpx.HTTPError):
        pass
    db.add(LoginEvent(account_id=account.id, ip_address=ip, location=location))
    db.commit()
    response.set_cookie(COOKIE, token, httponly=True, secure=settings.account_cookie_secure, samesite="lax", max_age=7 * 86400, path="/")
    return public_account(account)


@router.get("/me")
def me(account: Account = Depends(require_account)):
    return public_account(account)


@router.post("/logout")
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    token = request.cookies.get(COOKIE)
    if token:
        db.query(AccountSession).filter_by(token_hash=hash_session_token(token)).delete()
        db.commit()
    response.delete_cookie(COOKIE, path="/")
    return {"message": "已退出"}


@router.get("/admin/stats")
def stats(_admin: Account = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.query(LoginEvent, Account).join(Account, LoginEvent.account_id == Account.id).order_by(LoginEvent.created_at.desc()).limit(100).all()
    return {"users": db.query(func.count(Account.id)).scalar(), "logins": db.query(func.count(LoginEvent.id)).scalar(), "active_users": db.query(func.count(func.distinct(LoginEvent.account_id))).filter(LoginEvent.created_at >= now() - timedelta(days=7)).scalar(), "events": [{"email": a.email, "ip": e.ip_address, "location": e.location, "created_at": e.created_at.isoformat() + "Z"} for e, a in rows]}


def room_item(message: RoomMessage, account: Account) -> dict:
    return {"id": str(message.id), "name": account.email.split("@")[0], "is_admin": account.is_admin, "content": message.content, "kind": message.kind, "created_at": message.created_at.isoformat() + "Z"}


@router.get("/room/messages")
def room_messages(_account: Account = Depends(require_account), db: Session = Depends(get_db)):
    rows = db.query(RoomMessage, Account).join(Account, RoomMessage.account_id == Account.id).order_by(RoomMessage.created_at.desc()).limit(100).all()
    return [room_item(m, a) for m, a in reversed(rows)]


@router.websocket("/room/ws")
async def room_socket(ws: WebSocket):
    origin = ws.headers.get("origin", "")
    from app.main import _cors_origin_regex, _cors_origins
    import re
    if origin not in _cors_origins() and not (_cors_origin_regex() and re.fullmatch(_cors_origin_regex(), origin)):
        await ws.close(code=1008)
        return
    db = SessionLocal()
    account = current_account(ws.cookies.get(COOKIE), db)
    if not account:
        db.close()
        await ws.close(code=1008)
        return
    await ws.accept()
    connections.add(ws)
    try:
        while True:
            data = await ws.receive_json()
            if not isinstance(data, dict):
                continue
            content = str(data.get("content", "")).strip()
            kind = data.get("kind", "chat")
            if not content or len(content) > 1000 or kind not in ("chat", "feedback"):
                continue
            # Recheck revocation and expiration for long-lived connections.
            if not current_account(ws.cookies.get(COOKIE), db):
                await ws.close(code=1008)
                break
            message = RoomMessage(account_id=account.id, content=content, kind=kind)
            db.add(message)
            db.commit()
            db.refresh(message)
            item = room_item(message, account)
            for peer in list(connections):
                try:
                    if not current_account(peer.cookies.get(COOKIE), db):
                        connections.discard(peer)
                        await peer.close(code=1008)
                        continue
                    await peer.send_json(item)
                except Exception:
                    connections.discard(peer)
    except WebSocketDisconnect:
        pass
    finally:
        connections.discard(ws)
        db.close()
