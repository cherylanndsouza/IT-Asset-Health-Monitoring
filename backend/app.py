import json
import os
import re
import socket
import time
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from dotenv import load_dotenv
from flask import Flask, g, jsonify, request
from flask_cors import CORS

# Load backend/.env before auth.py reads SECRET_KEY
load_dotenv(Path(__file__).with_name(".env"))

from auth import auth_bp, init_db, login_required  # noqa: E402
from health import collect_snapshot, health_bp, init_health_tables  # noqa: E402

GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"
FALLBACK_MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b"]
RETRYABLE_CODES = {429, 500, 502, 503, 504}
PLACEHOLDER_KEYS = {
    "replace-with-your-groq-api-key",
    "your-groq-api-key",
    "your_api_key",
}

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 64 * 1024  # reject huge request bodies

# Allow the React dev server (running on a different port) to call this API
CORS(app, origins=["http://localhost:5173", "http://127.0.0.1:5173"])

init_db()
init_health_tables()
app.register_blueprint(auth_bp)
app.register_blueprint(health_bp)


def clean_reply(text):
    """Strip leftover markdown so the chat bubble shows clean plain text."""
    text = re.sub(r"\*\*|__|`", "", text)
    text = re.sub(r"(?m)^\s{0,3}#{1,6}\s*", "", text)
    text = re.sub(r"(?m)^\s*\|?[-:| ]{3,}\|?\s*$", "", text)  # table divider rows
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({"status": "ok", "message": "Flask backend is running"})


@app.route("/api/chat", methods=["POST"])
@login_required
def chat():
    api_key = os.getenv("GROQ_API_KEY", "").strip()
    if not api_key:
        return jsonify({
            "error": "Groq is not configured. Add GROQ_API_KEY to backend/.env and restart the backend."
        }), 503
    if api_key.lower() in PLACEHOLDER_KEYS:
        return jsonify({
            "error": "GROQ_API_KEY is still the example placeholder. Replace it in backend/.env with a valid Groq API key, then restart the backend."
        }), 503

    payload = request.get_json(silent=True)
    messages = payload.get("messages") if isinstance(payload, dict) else None
    if not isinstance(messages, list) or not messages:
        return jsonify({"error": "Send at least one chat message."}), 400

    conversation = []
    for message in messages[-10:]:
        if not isinstance(message, dict):
            return jsonify({"error": "Each chat message must include a role and text."}), 400

        role = message.get("role")
        text = message.get("text")
        if role not in ("user", "assistant") or not isinstance(text, str) or not text.strip():
            return jsonify({"error": "Each chat message must include a valid role and non-empty text."}), 400
        text = text.strip()
        if role == "user" and len(text) > 500:
            return jsonify({"error": "Chat messages must be 500 characters or fewer."}), 400
        if role == "assistant":
            text = text[:2000]  # keep old AI replies from bloating the history

        conversation.append({"role": role, "content": text})

    # The conversation should start with a user message
    while conversation and conversation[0]["role"] == "assistant":
        conversation.pop(0)
    if not conversation:
        return jsonify({"error": "Send at least one message from the user."}), 400

    snapshot = collect_snapshot(g.user["user_id"])
    system_instruction = (
        "You are a PC health assistant inside a monitoring dashboard. Answer ONLY what the user "
        "asked, in about 60 to 120 words (2 to 5 short sentences). Do not list every reading "
        "unless asked. Use plain text only: no tables, no headings, no bold, no markdown. If a "
        "list helps, use short lines starting with '-'. Use only the data below. If a value is "
        "null (for example temperature or battery), say it is not available on this PC instead "
        "of guessing. Never recommend deleting system files or disabling security protections. "
        "Do not claim you inspected files, installed software, or drive health."
        f"\n\nCurrent data:\n{json.dumps(snapshot)}"
    )

    preferred = os.getenv("GROQ_MODEL", "").strip()
    models_to_try = ([preferred] if preferred else []) + [
        m for m in FALLBACK_MODELS if m != preferred
    ]

    result = None
    last_error = "Groq is unavailable right now. Please try again shortly."
    last_status = 502

    for model in models_to_try:
        body = json.dumps({
            "model": model,
            "messages": [{"role": "system", "content": system_instruction}] + conversation,
            "max_tokens": 1024,
            "reasoning_effort": "low",
            "temperature": 0.3,
        }).encode("utf-8")

        for attempt in range(2):  # 2 tries per model
            groq_request = Request(
                GROQ_URL,
                data=body,
                headers={
                    "Content-Type": "application/json",
                    "Authorization": f"Bearer {api_key}",
                    # Groq can block urllib's default User-Agent with a 403
                    "User-Agent": "it-asset-health-monitor/1.0",
                },
                method="POST",
            )
            try:
                with urlopen(groq_request, timeout=25) as response:
                    result = json.loads(response.read().decode("utf-8"))
                break
            except HTTPError as error:
                app.logger.error("Model %s returned HTTP %s", model, error.code)
                try:
                    err_payload = json.loads(error.read().decode("utf-8"))
                    msg = err_payload.get("error", {}).get("message", "")
                except (AttributeError, UnicodeDecodeError, json.JSONDecodeError):
                    msg = ""
                msg = str(msg).replace(api_key, "[redacted]").strip()[:300]
                last_error = (
                    f"Groq returned HTTP {error.code}: {msg}" if msg
                    else f"Groq returned HTTP {error.code}."
                )
                last_status = 502
                if error.code == 404:
                    break  # model unavailable: try the next one
                if error.code not in RETRYABLE_CODES:
                    break  # bad key or bad request: retrying won't help
                time.sleep(1.5 * (attempt + 1))
            except (TimeoutError, socket.timeout):
                app.logger.error("Model %s timed out", model)
                last_error = "Groq took too long to respond. Please try again."
                last_status = 504
                break
            except URLError as error:
                app.logger.error("Could not reach Groq: %s", error.reason)
                last_error = "Could not connect to Groq. Check the backend network connection."
                last_status = 502
                break
            except (UnicodeDecodeError, json.JSONDecodeError):
                last_error = "Groq returned an unreadable response. Please try again."
                last_status = 502
                break
        if result is not None:
            break

    if result is None:
        return jsonify({"error": last_error}), last_status

    try:
        reply = clean_reply(result["choices"][0]["message"]["content"] or "")
    except (KeyError, IndexError, TypeError):
        reply = ""

    if not reply:
        app.logger.error("Groq returned no text: %s", str(result)[:300])
        return jsonify({"error": "Groq did not return an answer. Please try again."}), 502

    return jsonify({"reply": reply})


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)