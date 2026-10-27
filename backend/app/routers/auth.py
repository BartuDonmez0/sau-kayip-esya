from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..models import User
from ..schemas import LoginIn, RegisterIn, TokenOut, UserOut
from ..security import create_token, current_user, hash_password, login_limiter, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])


def user_out(u: User) -> UserOut:
    return UserOut(id=u.id, email=u.email, full_name=u.full_name, phone=u.phone)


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


@router.post("/login", response_model=TokenOut)
def login(body: LoginIn, db: Session = Depends(get_db)):
    email = body.email.lower()
    login_limiter.check(email)
    user = db.scalar(select(User).where(User.email == email))
    if user is None or not verify_password(body.password, user.password_hash):
        login_limiter.fail(email)
        raise HTTPException(401, "E-posta veya şifre hatalı")
    login_limiter.reset(email)
    return TokenOut(token=create_token(user.id), user=user_out(user))


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(current_user)):
    return user_out(user)
