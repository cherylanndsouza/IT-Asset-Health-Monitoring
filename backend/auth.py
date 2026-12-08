"""Authentication: SQLite users table, signup/login/me routes, JWT protection."""
import logging
import os
import re
import secrets
import sqlite3
import threading
import time
import unicodedata
from datetime import datetime, timedelta, timezone
from functools import wraps
from pathlib import Path

import jwt
from flask import Blueprint, g, jsonify, request
from werkzeug.security import check_password_hash, generate_password_hash

log = logging.getLogger(__name__)

DB_PATH = Path(__file__).with_name("users.db")
JWT_ALGORITHM = "HS256"
EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")

MAX_LOGIN_FAILURES = 5
LOGIN_WINDOW_SECONDS = 15 * 60
MAX_SIGNUPS_PER_HOUR = 10

SECRET_PLACEHOLDERS = {"", "replace-with-a-long-random-secret", "change-me"}
_fallback_secret = secrets.token_hex(32)
_DUMMY_HASH = generate_password_hash("not-a-real-password")

auth_bp = Blueprint("auth", __name__)


# ---------- configuration ----------
def get_secret():
    value = os.getenv("SECRET_KEY", "").strip()
    return _fallback_secret if value in SECRET_PLACEHOLDERS else value


def token_hours():
    try:
        return max(1, int(os.getenv("JWT_EXPIRY_HOURS", "8")))
    except ValueError:
        return 8


# ---------- database ----------
def init_db():
    with sqlite3.connect(DB_PATH) as db:
        db.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                user_id       INTEGER PRIMARY KEY AUTOINCREMENT,
                name          TEXT NOT NULL,
                email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
                password_hash TEXT NOT NULL,
                created_at    TEXT NOT NULL
            )
            """
        )
    if os.getenv("SECRET_KEY", "").strip() in SECRET_PLACEHOLDERS:
        log.warning(
            "SECRET_KEY is not set in .env. Using a temporary key: everyone will be "
            "logged out whenever the backend restarts."
        )


def get_db():
    if "db" not in g:
        g.db = sqlite3.connect(DB_PATH)
        g.db.row_factory = sqlite3.Row
    return g.db


@auth_bp.teardown_app_request
def close_db(_error):
    db = g.pop("db", None)
    if db is not None:
        db.close()


# ---------- simple in-memory rate limiting ----------
_attempts = {}
_lock = threading.Lock()


def _recent(key, window):
    now = time.time()
    entries = [t for t in _attempts.get(key, []) if now - t < window]
    _attempts[key] = entries
    return entries


def is_rate_limited(key, limit, window):
    with _lock:
        return len(_recent(key, window)) >= limit


def record_attempt(key, window):
    with _lock:
        _recent(key, window).append(time.time())


def clear_attempts(key):
    with _lock:
        _attempts.pop(key, None)


# ---------- validation (the frontend repeats these rules) ----------
def name_error(name):
    if not name:
        return "Name is required."
    if len(name) < 2:
        return "Name must be at least 2 characters."
    if len(name) > 50:
        return "Name must be 50 characters or fewer."
    if unicodedata.category(name[0])[0] != "L" or not all(
        unicodedata.category(c)[0] in "LM" or c in " .'-" for c in name
    ):
        return "Name can only contain letters, spaces, apostrophes, dots and hyphens."
    return ""


def email_error(email):
    if not email:
        return "Email is required."
    if len(email) > 254 or ".." in email or not EMAIL_RE.match(email):
        return "Enter a valid email address."
    return ""


def password_error(password):
    if not isinstance(password, str) or not password:
        return "Password is required."
    if len(password) < 8:
        return "Password must be at least 8 characters."
    if len(password) > 64:
        return "Password must be 64 characters or fewer."
    if re.search(r"\s", password):
        return "Password cannot contain spaces."
    if not re.search(r"[A-Z]", password):
        return "Password needs at least one uppercase letter."
    if not re.search(r"[a-z]", password):
        return "Password needs at least one lowercase letter."
    if not re.search(r"[0-9]", password):
        return "Password needs at least one number."
    if not re.search(r"[^A-Za-z0-9\s]", password):
        return "Password needs at least one special character."
    return ""


def clean_text(value):
    return value.strip() if isinstance(value, str) else ""


def bad_fields(errors, status=400):
    return jsonify({"error": "Please fix the highlighted fields.", "errors": errors}), status


# ---------- tokens ----------
def create_token(user_id):
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "iat": now,
        "exp": now + timedelta(hours=token_hours()),
    }
    return jwt.encode(payload, get_secret(), algorithm=JWT_ALGORITHM)


def public_user(row):
    return {"id": row["user_id"], "name": row["name"], "email": row["email"]}


def login_required(view):
    @wraps(view)
    def wrapped(*args, **kwargs):
        header = request.headers.get("Authorization", "")
        if not header.startswith("Bearer "):
            return jsonify({"error": "Please log in to continue."}), 401
        try:
            data = jwt.decode(header[7:].strip(), get_secret(), algorithms=[JWT_ALGORITHM])
            user_id = int(data["sub"])
        except jwt.ExpiredSignatureError:
            return jsonify({"error": "Your session has expired. Please log in again."}), 401
        except (jwt.InvalidTokenError, KeyError, ValueError):
            return jsonify({"error": "Invalid session. Please log in again."}), 401

        row = get_db().execute(
            "SELECT user_id, name, email FROM users WHERE user_id = ?", (user_id,)
        ).fetchone()
        if row is None:
            return jsonify({"error": "Account not found. Please log in again."}), 401

        g.user = row
        return view(*args, **kwargs)

    return wrapped


# ---------- routes ----------
@auth_bp.post("/api/signup")
def signup():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Send the signup details as JSON."}), 400

    name = " ".join(clean_text(data.get("name")).split())
    email = clean_text(data.get("email")).lower()
    password = data.get("password")
    confirm = data.get("confirmPassword")

    errors = {
        "name": name_error(name),
        "email": email_error(email),
        "password": password_error(password),
    }
    if not errors["password"]:
        if not isinstance(confirm, str) or not confirm:
            errors["confirmPassword"] = "Please confirm your password."
        elif confirm != password:
            errors["confirmPassword"] = "Passwords do not match."
    errors = {field: message for field, message in errors.items() if message}
    if errors:
        return bad_fields(errors)

    ip = request.remote_addr or "unknown"
    signup_key = f"signup:{ip}"
    if is_rate_limited(signup_key, MAX_SIGNUPS_PER_HOUR, 3600):
        return jsonify({"error": "Too many accounts created from this device. Try again later."}), 429

    db = get_db()
    try:
        cursor = db.execute(
            "INSERT INTO users (name, email, password_hash, created_at) VALUES (?, ?, ?, ?)",
            (name, email, generate_password_hash(password),
             datetime.now(timezone.utc).isoformat(timespec="seconds")),
        )
        db.commit()
    except sqlite3.IntegrityError:
        return bad_fields({"email": "An account with this email already exists."}, 409)

    record_attempt(signup_key, 3600)
    user = {"id": cursor.lastrowid, "name": name, "email": email}
    return jsonify({"token": create_token(cursor.lastrowid), "user": user}), 201


@auth_bp.post("/api/login")
def login():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": "Send the login details as JSON."}), 400

    email = clean_text(data.get("email")).lower()
    password = data.get("password")

    errors = {}
    if not email:
        errors["email"] = "Email is required."
    elif email_error(email):
        errors["email"] = "Enter a valid email address."
    if not isinstance(password, str) or not password:
        errors["password"] = "Password is required."
    if errors:
        return bad_fields(errors)

    key = f"login:{request.remote_addr or 'unknown'}:{email}"
    if is_rate_limited(key, MAX_LOGIN_FAILURES, LOGIN_WINDOW_SECONDS):
        return jsonify({"error": "Too many failed attempts. Please try again in 15 minutes."}), 429

    row = get_db().execute(
        "SELECT user_id, name, email, password_hash FROM users WHERE email = ?", (email,)
    ).fetchone()

    # Always check a hash, so response time doesn't reveal whether the email exists
    password_ok = check_password_hash(row["password_hash"] if row else _DUMMY_HASH, password)
    if row is None or not password_ok:
        record_attempt(key, LOGIN_WINDOW_SECONDS)
        return jsonify({"error": "Invalid email or password."}), 401

    clear_attempts(key)
    return jsonify({"token": create_token(row["user_id"]), "user": public_user(row)})


@auth_bp.get("/api/me")
@login_required
def me():
    return jsonify({"user": public_user(g.user)})