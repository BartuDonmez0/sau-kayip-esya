from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..models import User
from ..schemas import LoginIn, PushTokenIn, RegisterIn, TokenOut, UserOut
from ..security import create_token, current_user, hash_password, login_limiter, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])


def user_out(u: User) -> UserOut:
    return UserOut(id=u.id, email=u.email, full_name=u.full_name, phone=u.phone, is_admin=u.is_admin)


@router.post("/register", response_model=TokenOut)
def register(body: RegisterIn, db: Session = Depends(get_db)):
    email = body.email.lower()
    domains = settings.email_domains
    if domains and email.rsplit("@", 1)[1] not in domains:
        raise HTTPException(400, "Yalnız üniversite e-postasıyla kayıt olunabilir: " + ", ".join(domains))
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(409, "Bu e-posta zaten kayıtlı")
    user = User(email=email, password_hash=hash_password(body.password),
                full_name=body.full_name.strip(), phone=body.phone)
    db.add(user)
    db.commit()
    return TokenOut(token=create_token(user.id), user=user_out(user))


TEST_DOMAIN = "ogr.sakarya.edu.tr"


def authenticate(db: Session, email: str, password: str) -> User:
    email = email.lower().strip()
    if "@" not in email:  # test hesapları kimlikle girer: test01 -> test01@ogr.sakarya.edu.tr
        email = f"{email}@{TEST_DOMAIN}"
    login_limiter.check(email)
    user = db.scalar(select(User).where(User.email == email))
    if user is None or not verify_password(password, user.password_hash):
        login_limiter.fail(email)
        raise HTTPException(401, "E-posta veya şifre hatalı")
    if user.suspended:
        raise HTTPException(403, "Hesabın askıya alındı. Yönetimle iletişime geç.")
    login_limiter.reset(email)
    return user


@router.post("/login", response_model=TokenOut)
def login(body: LoginIn, db: Session = Depends(get_db)):
    user = authenticate(db, body.email, body.password)
    return TokenOut(token=create_token(user.id), user=user_out(user))


@router.post("/token", include_in_schema=False)
def token(form: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    """Swagger "Authorize" formu: username alanına e-posta yazılır."""
    user = authenticate(db, form.username, form.password)
    return {"access_token": create_token(user.id), "token_type": "bearer"}


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(current_user)):
    return user_out(user)


@router.post("/push-token", status_code=204)
def push_token(body: PushTokenIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Derlenmiş uygulama Expo push token'ını kaydeder; çıkışta `null` ile silinir."""
    user.push_token = body.token
    db.commit()
