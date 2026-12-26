import os
import json
import hashlib
import urllib.request
import urllib.error
from pathlib import Path
from collections import Counter
from flask import Flask, render_template, request, jsonify

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 2 * 1024 * 1024

OLLAMA_URL = os.environ.get("OLLAMA_URL", "http://localhost:11434")
OLLAMA_MODEL = os.environ.get("OLLAMA_MODEL", "llama3.2")
MAX_SCAN_FILES = 5000
SYSTEM_PROMPT = """You are Clearspace AI, a careful digital organization assistant.
Always respond in English unless the user asks for another language.
Give practical, reversible file-organization advice. Never claim to have moved,
deleted, renamed, or inspected files unless the application explicitly reports it.
Prefer suggestions that preserve originals. Be concise and structured."""

def safe_folder(raw):
    if not raw or not str(raw).strip():
        raise ValueError("Choose a folder first.")
    path = Path(raw).expanduser().resolve()
    if not path.exists() or not path.is_dir():
        raise ValueError("That folder does not exist or is not a folder.")
    return path

def scan_folder(folder):
    items = []
    skipped = 0
    for current, dirs, names in os.walk(folder):
        dirs[:] = [d for d in dirs if d not in {".git", "__pycache__", "node_modules"}]
        for name in names:
            if len(items) >= MAX_SCAN_FILES:
                skipped += 1
                continue
            p = Path(current) / name
            try:
                st = p.stat()
                if not p.is_file():
                    continue
                ext = p.suffix.lower() or "no extension"
                if ext in {".jpg", ".jpeg", ".png", ".gif", ".webp", ".svg", ".bmp"}:
                    category = "Images"
                elif ext in {".pdf", ".doc", ".docx", ".txt", ".rtf", ".odt"}:
                    category = "Documents"
                elif ext in {".mp4", ".mov", ".mkv", ".avi", ".mp3", ".wav", ".flac"}:
                    category = "Media"
                elif ext in {".zip", ".rar", ".7z", ".tar", ".gz"}:
                    category = "Archives"
                elif ext in {".py", ".js", ".html", ".css", ".json", ".java", ".cpp"}:
                    category = "Code"
                else:
                    category = "Other"
                rel = str(p.relative_to(folder))
                items.append({
                    "name": name, "path": str(p), "relative": rel,
                    "extension": ext, "category": category,
                    "size": st.st_size, "modified": st.st_mtime
                })
            except (OSError, PermissionError):
                continue
    return items, skipped

@app.route("/")
def index():
    return render_template("index.html", model=OLLAMA_MODEL)

@app.route("/api/choose-folder", methods=["POST"])
def choose_folder():
    try:
        import tkinter as tk
        from tkinter import filedialog
        root = tk.Tk()
        root.withdraw()
        root.attributes("-topmost", True)
        selected = filedialog.askdirectory(title="Choose a folder to organize")
        root.destroy()
        return jsonify(folder=selected)
    except Exception as e:
        return jsonify(error="Folder picker unavailable. Enter a folder path manually."), 500

@app.route("/api/scan", methods=["POST"])
def scan():
    data = request.get_json(silent=True) or {}
    try:
        folder = safe_folder(data.get("folder", ""))
        items, skipped = scan_folder(folder)
        counts = Counter(x["category"] for x in items)
        total_bytes = sum(x["size"] for x in items)
        return jsonify(
            folder=str(folder), items=items, total_files=len(items),
            total_bytes=total_bytes, categories=dict(counts), skipped=skipped
        )
    except ValueError as e:
        return jsonify(error=str(e)), 400

@app.route("/api/duplicates", methods=["POST"])
def duplicates():
    data = request.get_json(silent=True) or {}
    try:
        folder = safe_folder(data.get("folder", ""))
        items, _ = scan_folder(folder)
        buckets = {}
        for item in items:
            key = (item["size"], item["size"] > 0)
            buckets.setdefault(key, []).append(item)
        groups = []
        for (size, _), group in buckets.items():
            if len(group) < 2:
                continue
            hashes = {}
            for item in group:
                try:
                    h = hashlib.sha256()
                    with open(item["path"], "rb") as f:
                        for chunk in iter(lambda: f.read(1024 * 1024), b""):
                            h.update(chunk)
                    hashes.setdefault(h.hexdigest(), []).append(item)
                except OSError:
                    pass
            for digest, matches in hashes.items():
                if len(matches) > 1:
                    groups.append({"hash": digest[:12], "size": size, "files": matches})
        return jsonify(groups=groups, duplicate_groups=len(groups),
                       duplicate_files=sum(len(g["files"]) for g in groups))
    except ValueError as e:
        return jsonify(error=str(e)), 400

@app.route("/api/ask-ai", methods=["POST"])
def ask_ai():
    data = request.get_json(silent=True) or {}
    question = str(data.get("question", "")).strip()
    context = data.get("context", {})
    if not question:
        return jsonify(error="Write a question first."), 400
    prompt = (
        "Folder overview (metadata only):\n" +
        json.dumps(context, ensure_ascii=False)[:12000] +
        "\n\nUser request: " + question +
        "\nGive a safe, practical plan. Do not invent file contents."
    )
    payload = {
        "model": OLLAMA_MODEL,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": prompt}
        ],
        "stream": False
    }
    try:
        req = urllib.request.Request(
            f"{OLLAMA_URL}/api/chat",
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST"
        )
        with urllib.request.urlopen(req, timeout=120) as response:
            result = json.loads(response.read().decode("utf-8"))
        return jsonify(reply=result["message"]["content"])
    except urllib.error.URLError:
        return jsonify(error="Cannot connect to Ollama. Start Ollama and make sure the model is installed."), 503
    except (KeyError, json.JSONDecodeError):
        return jsonify(error="Ollama returned an unexpected response."), 502
    except Exception:
        return jsonify(error="Something went wrong. Please try again."), 500

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False)