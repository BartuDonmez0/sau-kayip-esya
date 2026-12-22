import time
from collections import defaultdict
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from .config import settings
from .db import get_db
from .models import User

# Mobil uygulama "Authorization: Bearer <token>" gönderir; OAuth2 şeması aynı başlığı okur ve
# Swagger'da (/docs) e-posta + şifreyle "Authorize" formunu açar.
oauth2 = OAuth2PasswordBearer(tokenUrl="auth/token", auto_error=False)


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode(), hashed.encode())


def create_token(user_id: int) -> str:
    exp = datetime.now(timezone.utc) + timedelta(minutes=settings.jwt_expire_minutes)
    return jwt.encode({"sub": str(user_id), "exp": exp}, settings.jwt_secret, algorithm="HS256")


def user_id_from_token(token: str) -> int | None:
    try:
        return int(jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        return None


def current_user(
    token: str | None = Depends(oauth2),
    db: Session = Depends(get_db),
) -> User:
    if token is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Giriş gerekli", headers={"WWW-Authenticate": "Bearer"})
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Oturum geçersiz")
    user = db.get(User, int(payload["sub"]))
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Kullanıcı bulunamadı")
    if user.suspended:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Hesabın askıya alındı. Yönetimle iletişime geç.")
    return user


def current_admin(user: User = Depends(current_user)) -> User:
    if not user.is_admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Yalnız yönetici")
    return user


def current_member(user: User = Depends(current_user)) -> User:
    """İlan ve eşleşme uçları: yönetici ilan vermez, eşleşmeye taraf olmaz."""
    if user.is_admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Yönetici hesabıyla ilan verilmez")
    return user


class LoginLimiter:
    """E-posta başına 15 dakikada 5 hatalı deneme. Tek süreçlik demo için bellek içi."""

    def __init__(self, limit: int = 5, window: int = 900):
        self.limit, self.window = limit, window
        self.fails: dict[str, list[float]] = defaultdict(list)

    def check(self, key: str) -> None:
        cutoff = time.time() - self.window
        self.fails[key] = [t for t in self.fails[key] if t > cutoff]
        if len(self.fails[key]) >= self.limit:
            raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Çok fazla hatalı deneme, 15 dk sonra tekrar dene")

    def fail(self, key: str) -> None:
        self.fails[key].append(time.time())

    def reset(self, key: str) -> None:
        self.fails.pop(key, None)


login_limiter = LoginLimiter()
