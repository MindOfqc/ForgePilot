"""Create or update an administrator; reads the password without echoing it."""
import getpass
import sys

from app.db.accounts import Account, AccountSession
from app.db.session import Base, SessionLocal, engine
from app.services.account_security import hash_password


def main():
    email = input("管理员 QQ 邮箱: ").strip().lower()
    password = getpass.getpass("管理员密码: ")
    if not email.endswith("@qq.com") or len(password) < 8:
        sys.exit("请输入 QQ 邮箱和至少 8 位的密码")
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        account = db.query(Account).filter_by(email=email).first()
        if not account:
            account = Account(email=email, password_hash=hash_password(password), is_admin=True)
            db.add(account)
        else:
            account.password_hash = hash_password(password)
            account.is_admin = True
            db.query(AccountSession).filter_by(account_id=account.id).delete()
        db.commit()
    print("管理员账号已设置。")


if __name__ == "__main__":
    main()
