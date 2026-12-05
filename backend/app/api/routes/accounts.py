"""Account registration, sessions, login statistics, and the community room."""
import base64
import hashlib
import hmac
import ipaddress
import io
import math
import secrets
import smtplib
import unicodedata
import uuid
import warnings
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage

import httpx
from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, Response, UploadFile, WebSocket, WebSocketDisconnect
from PIL import Image, ImageDraw, ImageFilter, ImageOps, UnidentifiedImageError
from pydantic import BaseModel, Field
from sqlalchemy import delete, func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.accounts import Account, AccountProfile, AccountRateLimit, AccountSession, EmailCode, LoginEvent, RoomMessage, SliderChallenge
from app.db.session import SessionLocal, get_db
from app.services.account_security import hash_password, verify_password, new_session_token, hash_session_token

router = APIRouter()
COOKIE = "forgepilot_session"
connections: set[WebSocket] = set()
MAX_AVATAR_BYTES = 5 * 1024 * 1024
MAX_AVATAR_PIXELS = 16_000_000
LOGIN_FAILURE_WINDOW = timedelta(minutes=10)
LOGIN_BACKOFF_MAX_SECONDS = 30


def now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _slider_challenge_image(target: int) -> dict[str, str]:
    width, height, scale = 360, 144, 2
    scaled_width, scaled_height = width * scale, height * scale
    palettes = (
        ((200, 225, 233), (235, 241, 216), (130, 178, 162), (81, 143, 117), (47, 98, 78), (250, 216, 145)),
        ((205, 224, 239), (245, 231, 211), (112, 157, 178), (78, 139, 149), (47, 103, 111), (255, 212, 135)),
        ((217, 231, 216), (246, 235, 194), (151, 184, 143), (102, 155, 110), (49, 105, 77), (250, 216, 132)),
    )
    theme = secrets.randbelow(len(palettes))
    sky_top, sky_bottom, far_color, near_color, dark_color, sun_color = palettes[theme]
    image = Image.new("RGB", (scaled_width, scaled_height))
    draw = ImageDraw.Draw(image)

    for y in range(scaled_height):
        ratio = y / (scaled_height - 1)
        color = tuple(round(start * (1 - ratio) + end * ratio) for start, end in zip(sky_top, sky_bottom))
        draw.line((0, y, scaled_width, y), fill=color)

    def xy(value: int) -> int:
        return value * scale

    sun_x = secrets.choice((42, 300, 318))
    draw.ellipse((xy(sun_x - 17), xy(15), xy(sun_x + 17), xy(49)), fill=sun_color)

    def cloud(x: int, y: int, size: int) -> None:
        color = (248, 250, 242)
        draw.ellipse((xy(x), xy(y + size // 3), xy(x + size), xy(y + size)), fill=color)
        draw.ellipse((xy(x + size // 3), xy(y), xy(x + size + size // 3), xy(y + size)), fill=color)
        draw.ellipse((xy(x + size * 2 // 3), xy(y + size // 4), xy(x + size * 5 // 3), xy(y + size)), fill=color)

    cloud(45, 18, 18)
    cloud(196, 26, 13)

    if theme == 1:
        horizon = xy(82)
        draw.polygon([(0, horizon), (scaled_width, horizon), (scaled_width, scaled_height), (0, scaled_height)], fill=(92, 166, 180))
        draw.polygon([(0, xy(111)), (xy(70), xy(101)), (xy(145), xy(112)), (xy(236), xy(98)), (scaled_width, xy(111)), (scaled_width, scaled_height), (0, scaled_height)], fill=(228, 204, 155))
        for row in (91, 101, 116):
            for x in range(12 + row % 8, width, 44):
                draw.line((xy(x), xy(row), xy(x + 17), xy(row)), fill=(204, 230, 219), width=scale)
        draw.polygon([(0, xy(82)), (xy(57), xy(67)), (xy(120), xy(84)), (xy(206), xy(70)), (xy(280), xy(83)), (scaled_width, xy(72)), (scaled_width, xy(88)), (0, xy(91))], fill=far_color)
    else:
        draw.polygon([(0, xy(88)), (xy(45), xy(61)), (xy(96), xy(82)), (xy(150), xy(53)), (xy(208), xy(81)), (xy(268), xy(60)), (scaled_width, xy(81)), (scaled_width, scaled_height), (0, scaled_height)], fill=far_color)
        draw.polygon([(0, xy(108)), (xy(54), xy(88)), (xy(116), xy(103)), (xy(188), xy(84)), (xy(255), xy(105)), (xy(313), xy(87)), (scaled_width, xy(104)), (scaled_width, scaled_height), (0, scaled_height)], fill=near_color)
        if theme == 2:
            for x, top in ((30, 88), (76, 96), (284, 89), (328, 97)):
                draw.rectangle((xy(x + 5), xy(top + 17), xy(x + 9), xy(133)), fill=dark_color)
                draw.ellipse((xy(x - 3), xy(top), xy(x + 17), xy(top + 24)), fill=dark_color)
                draw.ellipse((xy(x), xy(top - 7), xy(x + 20), xy(top + 17)), fill=(76, 128, 91))

    for x, y in ((23, 122), (115, 131), (219, 122), (337, 126)):
        draw.ellipse((xy(x), xy(y), xy(x + 3), xy(y + 3)), fill=(255, 241, 197))

    # The movable tile and the cutout share one anti-aliased jigsaw mask.
    piece_size, piece_top = 46, 48
    piece_scale = piece_size * scale
    mask = Image.new("L", (piece_scale, piece_scale), 0)
    mask_draw = ImageDraw.Draw(mask)
    mask_draw.rounded_rectangle((xy(8), xy(8), xy(38), xy(38)), radius=xy(4), fill=255)
    mask_draw.ellipse((xy(15), 0, xy(31), xy(16)), fill=255)
    mask_draw.ellipse((xy(30), xy(15), piece_scale - 1, xy(31)), fill=255)
    mask_draw.ellipse((xy(15), xy(30), xy(31), piece_scale - 1), fill=255)
    mask_draw.ellipse((0, xy(15), xy(16), xy(31)), fill=0)

    piece_box = (xy(target), xy(piece_top), xy(target + piece_size), xy(piece_top + piece_size))
    source_piece = image.crop(piece_box).convert("RGBA")
    outer_mask = mask.filter(ImageFilter.MaxFilter(7))
    piece = Image.new("RGBA", mask.size, (0, 0, 0, 0))
    piece.paste((255, 255, 255, 255), (0, 0), outer_mask)
    piece.paste(source_piece, (0, 0), mask)

    shadow = mask.filter(ImageFilter.GaussianBlur(xy(2)))
    image.paste((28, 63, 48), (piece_box[0] + xy(2), piece_box[1] + xy(2)), shadow)
    image.paste((255, 255, 255), (piece_box[0], piece_box[1]), outer_mask)
    image.paste(dark_color, (piece_box[0], piece_box[1]), mask)

    def data_uri(bitmap: Image.Image) -> str:
        output = io.BytesIO()
        bitmap.save(output, format="PNG", optimize=True)
        encoded = base64.b64encode(output.getvalue()).decode("ascii")
        return f"data:image/png;base64,{encoded}"

    rendered = image.resize((width, height), Image.Resampling.LANCZOS)
    rendered_piece = piece.resize((piece_size, piece_size), Image.Resampling.LANCZOS)
    return {"image": data_uri(rendered), "piece": data_uri(rendered_piece)}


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


def profile_name(account: Account, profile: AccountProfile | None) -> str:
    return profile.display_name if profile and profile.display_name else account.email.split("@")[0]


def avatar_url(account: Account, profile: AccountProfile | None) -> str | None:
    if not profile or not profile.avatar_version:
        return None
    return f"/api/account/avatars/{account.id}?v={profile.avatar_version}"


def public_account(account: Account, profile: AccountProfile | None) -> dict:
    return {"id": str(account.id), "name": profile_name(account, profile), "email": account.email,
            "is_admin": account.is_admin, "bio": profile.bio if profile and profile.bio else "",
            "avatar_url": avatar_url(account, profile)}


def normalize_avatar(data: bytes) -> bytes:
    """Decode a supported image and save a small, metadata-free square PNG."""
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(data)) as source:
                if source.format not in {"JPEG", "PNG", "WEBP"} or getattr(source, "n_frames", 1) != 1:
                    raise HTTPException(400, "请选择静态 JPG、PNG 或 WebP 图片")
                if source.width * source.height > MAX_AVATAR_PIXELS or max(source.size) > 8192:
                    raise HTTPException(400, "图片尺寸过大，请选择最长边不超过 8192 且不超过 1600 万像素的图片")
                source.load()
                oriented = ImageOps.exif_transpose(source)
                has_alpha = "A" in oriented.getbands() or "transparency" in oriented.info
                converted = oriented.convert("RGBA" if has_alpha else "RGB")
                square = ImageOps.fit(converted, (384, 384), method=Image.Resampling.LANCZOS)
                output = io.BytesIO()
                square.save(output, format="PNG", optimize=True)
                return output.getvalue()
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError, Image.DecompressionBombWarning):
        raise HTTPException(400, "图片无法读取，请选择有效的 JPG、PNG 或 WebP 图片") from None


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


def _login_failure_key(email: str) -> str:
    digest = hmac.new(settings.token_encryption_key.encode(), email.encode(), hashlib.sha256).hexdigest()
    return f"login-email:{digest}"


def _as_utc(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def enforce_login_backoff(db: Session, email: str) -> None:
    key = _login_failure_key(email)
    row = db.query(AccountRateLimit).filter_by(key=key).with_for_update().first()
    if row is None:
        return

    current = datetime.now(timezone.utc)
    last_failure = _as_utc(row.window_start)
    if last_failure < current - LOGIN_FAILURE_WINDOW:
        db.delete(row)
        db.commit()
        return

    backoff = min(2 ** min(max(row.count - 1, 0), 5), LOGIN_BACKOFF_MAX_SECONDS)
    retry_after = backoff - (current - last_failure).total_seconds()
    if retry_after > 0:
        seconds = max(1, math.ceil(retry_after))
        raise HTTPException(
            429,
            f"登录失败次数较多，请在 {seconds} 秒后重试",
            headers={"Retry-After": str(seconds)},
        )


def record_login_failure(db: Session, email: str) -> None:
    key = _login_failure_key(email)
    row = db.query(AccountRateLimit).filter_by(key=key).with_for_update().first()
    current = datetime.now(timezone.utc)
    if row is None:
        row = AccountRateLimit(key=key, count=0, window_start=current)
        db.add(row)
    row.count += 1
    row.window_start = current
    db.commit()


def clear_login_failures(db: Session, email: str) -> None:
    db.query(AccountRateLimit).filter_by(key=_login_failure_key(email)).delete(synchronize_session=False)
    db.commit()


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
    position: int = Field(ge=0, le=314)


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
    target = secrets.randbelow(183) + 78
    challenge_id = secrets.token_urlsafe(24)
    db.add(SliderChallenge(id=challenge_id, target=target, expires_at=now() + timedelta(minutes=3)))
    db.commit()
    # Keep the exact target coordinate in the database, not in inspectable vector markup.
    return {"id": challenge_id, **_slider_challenge_image(target)}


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
    enforce_login_backoff(db, email)
    account = db.query(Account).filter_by(email=email).first()
    if not account or not verify_password(payload.password, account.password_hash):
        record_login_failure(db, email)
        raise HTTPException(401, "账号或密码错误")
    clear_login_failures(db, email)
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
    return public_account(account, db.get(AccountProfile, account.id))


@router.get("/me")
def me(account: Account = Depends(require_account), db: Session = Depends(get_db)):
    return public_account(account, db.get(AccountProfile, account.id))


@router.post("/profile")
async def update_profile(
    name: str = Form(..., max_length=64),
    bio: str = Form("", max_length=160),
    remove_avatar: bool = Form(False),
    avatar: UploadFile | None = File(None),
    account: Account = Depends(require_account),
    db: Session = Depends(get_db),
):
    name = name.strip()
    bio = bio.replace("\r\n", "\n").replace("\r", "\n").strip()
    if not name or any(unicodedata.category(char) in {"Cc", "Cs"} for char in name):
        raise HTTPException(400, "请输入 1 至 64 个字符的昵称")
    if any(unicodedata.category(char) in {"Cc", "Cs"} and char != "\n" for char in bio):
        raise HTTPException(400, "个人简介包含无效字符")
    if avatar and remove_avatar:
        raise HTTPException(400, "请选择上传新头像或移除头像")

    avatar_png = None
    if avatar:
        try:
            data = await avatar.read(MAX_AVATAR_BYTES + 1)
        finally:
            await avatar.close()
        if len(data) > MAX_AVATAR_BYTES:
            raise HTTPException(413, "头像图片不能超过 5 MB")
        avatar_png = normalize_avatar(data)

    profile = db.get(AccountProfile, account.id)
    if profile is None:
        profile = AccountProfile(account_id=account.id)
        db.add(profile)
    profile.display_name = name
    profile.bio = bio or None
    if avatar_png is not None:
        profile.avatar_png = avatar_png
        profile.avatar_version = hashlib.sha256(avatar_png).hexdigest()[:16]
    elif remove_avatar:
        profile.avatar_png = None
        profile.avatar_version = None
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "资料已发生变化，请刷新后重试") from None
    db.refresh(profile)
    result = public_account(account, profile)
    event = {"type": "profile_updated", "account_id": result["id"], "name": result["name"], "avatar_url": result["avatar_url"]}
    for peer in list(connections):
        try:
            if not current_account(peer.cookies.get(COOKIE), db):
                connections.discard(peer)
                await peer.close(code=1008)
                continue
            await peer.send_json(event)
        except Exception:
            connections.discard(peer)
    return result


@router.get("/avatars/{account_id}")
def get_avatar(account_id: uuid.UUID, _account: Account = Depends(require_account), db: Session = Depends(get_db)):
    profile = db.get(AccountProfile, account_id)
    if not profile or not profile.avatar_png:
        raise HTTPException(404, "头像不存在")
    return Response(content=profile.avatar_png, media_type="image/png", headers={"Cache-Control": "private, no-cache", "X-Content-Type-Options": "nosniff"})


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


def room_item(message: RoomMessage, account: Account, profile: AccountProfile | None) -> dict:
    return {"id": str(message.id), "account_id": str(account.id), "name": profile_name(account, profile),
            "avatar_url": avatar_url(account, profile), "is_admin": account.is_admin,
            "content": message.content, "kind": message.kind, "created_at": message.created_at.isoformat() + "Z"}


@router.get("/room/messages")
def room_messages(_account: Account = Depends(require_account), db: Session = Depends(get_db)):
    rows = (db.query(RoomMessage, Account, AccountProfile)
            .join(Account, RoomMessage.account_id == Account.id)
            .outerjoin(AccountProfile, AccountProfile.account_id == Account.id)
            .order_by(RoomMessage.created_at.desc()).limit(100).all())
    return [room_item(message, account, profile) for message, account, profile in reversed(rows)]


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
            db.expire_all()
            account = current_account(ws.cookies.get(COOKIE), db)
            if not account:
                await ws.close(code=1008)
                break
            message = RoomMessage(account_id=account.id, content=content, kind=kind)
            db.add(message)
            db.commit()
            db.refresh(message)
            item = room_item(message, account, db.get(AccountProfile, account.id))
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
