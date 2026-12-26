# Clearspace — Digital Declutter

A polished desktop-first file organization dashboard built with Python, Flask, HTML, CSS, JavaScript and optional local AI through Ollama.

## Preview

![Clearspace Desktop App](screenshots/clearspace.png)

## Features

- Scan a folder and review file counts, sizes and categories.
- Search and filter scanned files.
- Find exact duplicate files using SHA-256 content hashes.
- Ask a local Ollama model for file-organization advice.
- Folder picker on supported desktop environments.
- PyWebView desktop window, with browser fallback.
- Privacy-first: file contents are not uploaded; only metadata is sent to your local Ollama instance when asking the AI.

**Safety by design:** Clearspace is read-only. It does not delete, move or rename files. Review suggestions and manage files yourself.

## Requirements

- Python 3.10+
- Ollama installed and running: https://ollama.com
- A model pulled locally, for example `llama3.2`

## Install

Open a terminal in this folder:

```bash
python -m venv .venv
```

Windows:

```bash
.venv\Scripts\activate
```

macOS / Linux:

```bash
source .venv/bin/activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

In another terminal, start Ollama and download the model:

```bash
ollama pull llama3.2
ollama serve
```

If Ollama is already running as a background service, you do not need to run `ollama serve` again.

## Run as a desktop app

```bash
python main.py
```

If PyWebView cannot initialize on your system, the app opens in your default browser instead.

## Run in browser (development)

```bash
python app.py
```

Then visit http://127.0.0.1:5000

## Configuration

Set environment variables before launching:

Windows PowerShell:

```powershell
$env:OLLAMA_MODEL="llama3.2"
$env:OLLAMA_URL="http://localhost:11434"
python main.py
```

macOS / Linux:

```bash
OLLAMA_MODEL=llama3.2 OLLAMA_URL=http://localhost:11434 python main.py
```

## Project structure

```text
Clearspace/
├── main.py
├── app.py
├── requirements.txt
├── README.md
├── templates/
│   └── index.html
└── static/
    ├── css/style.css
    └── js/app.js
```

## Notes

- Folder scanning is limited to 5,000 files per scan to keep the interface responsive.
- Duplicate detection hashes files with matching sizes; hashing can take time for large files.
- The app binds Flask to `127.0.0.1` and does not expose a public network server.
- For production distribution, package and sign the desktop app for the target operating system and add an installer.
