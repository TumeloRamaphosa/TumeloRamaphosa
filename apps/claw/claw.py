#!/usr/bin/env python3
"""claw — a tiny cross-device chat/coding agent for the Studex mesh.

Reads a prompt, routes to the configured LLM backend (ollama / claude /
openai), streams the response to stdout, and appends every exchange to today's
Obsidian daily note.

One process per shell. No gateway, no daemon. Runs on anything with Python 3.9+
and the `requests` package — Pixel/Samsung via Termux, Mac mini, Bazzite.

Configure via environment variables or ~/.claw.env:

  CLAW_BACKEND   ollama | claude | openai            (default: ollama)
  CLAW_MODEL     e.g. qwen2.5:32b | claude-opus-4-7 | gpt-5
  CLAW_ENDPOINT  Ollama base URL (default http://127.0.0.1:11434)
                 Point this at your shared Ollama over Tailscale, e.g.
                 http://100.64.1.10:11434
  CLAW_API_KEY   Claude/OpenAI/Ollama Cloud key (ignored for local Ollama)
  CLAW_VAULT     path to your Obsidian vault (daily notes written under Daily/)
  CLAW_PERSONA   optional system prompt (one line or multi-line)

Usage:
  claw "fix this python traceback: ..."
  echo "summarise this" | claw
  claw --backend claude --model claude-opus-4-7 "draft the release notes"
  claw --info                     # print current config
  claw --no-save "throwaway q"    # don't write to vault
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from datetime import datetime
from pathlib import Path


# ── Config loading (no third-party deps) ──────────────────────────────
def _load_dotenv(path: Path) -> None:
    if not path.exists():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


_load_dotenv(Path.home() / ".claw.env")

BACKEND = os.environ.get("CLAW_BACKEND", "ollama").lower()
MODEL = os.environ.get("CLAW_MODEL", "qwen2.5:7b")
ENDPOINT = os.environ.get("CLAW_ENDPOINT", "http://127.0.0.1:11434").rstrip("/")
API_KEY = os.environ.get("CLAW_API_KEY", "")
VAULT = os.environ.get("CLAW_VAULT", "").strip()
PERSONA = os.environ.get("CLAW_PERSONA", "")


# ── Obsidian daily-note append ────────────────────────────────────────
def _daily_note_path() -> Path | None:
    if not VAULT:
        return None
    root = Path(VAULT).expanduser()
    daily = root / "Daily"
    daily.mkdir(parents=True, exist_ok=True)
    return daily / f"{datetime.now().strftime('%Y-%m-%d')}.md"


def _append_to_vault(prompt: str, response: str, model: str, backend: str) -> Path | None:
    path = _daily_note_path()
    if path is None:
        return None
    ts = datetime.now().strftime("%H:%M")
    entry = (
        f"\n## {ts} · claw · {backend}/{model}\n\n"
        f"**Q:** {prompt}\n\n"
        f"{response}\n"
    )
    with path.open("a", encoding="utf-8") as fh:
        fh.write(entry)
    return path


# ── Backends (streaming) ──────────────────────────────────────────────
def _stream_print(token: str, buf: list[str]) -> None:
    sys.stdout.write(token)
    sys.stdout.flush()
    buf.append(token)


def call_ollama(prompt: str) -> str:
    import requests

    payload: dict = {"model": MODEL, "prompt": prompt, "stream": True}
    if PERSONA:
        payload["system"] = PERSONA
    headers: dict = {}
    if API_KEY:  # Ollama Cloud uses Bearer auth
        headers["Authorization"] = f"Bearer {API_KEY}"

    buf: list[str] = []
    with requests.post(
        f"{ENDPOINT}/api/generate",
        json=payload,
        headers=headers,
        stream=True,
        timeout=180,
    ) as r:
        r.raise_for_status()
        for line in r.iter_lines():
            if not line:
                continue
            try:
                obj = json.loads(line)
            except json.JSONDecodeError:
                continue
            _stream_print(obj.get("response", ""), buf)
            if obj.get("done"):
                break
    sys.stdout.write("\n")
    return "".join(buf)


def call_claude(prompt: str) -> str:
    import requests

    headers = {
        "x-api-key": API_KEY,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
    }
    payload = {
        "model": MODEL or "claude-opus-4-7",
        "max_tokens": 4096,
        "messages": [{"role": "user", "content": prompt}],
        "stream": True,
    }
    if PERSONA:
        payload["system"] = PERSONA

    buf: list[str] = []
    with requests.post(
        "https://api.anthropic.com/v1/messages",
        headers=headers,
        json=payload,
        stream=True,
        timeout=180,
    ) as r:
        r.raise_for_status()
        for line in r.iter_lines():
            if not line or not line.startswith(b"data: "):
                continue
            data = line[6:]
            if data == b"[DONE]":
                break
            try:
                obj = json.loads(data)
            except json.JSONDecodeError:
                continue
            if obj.get("type") == "content_block_delta":
                _stream_print(obj.get("delta", {}).get("text", ""), buf)
    sys.stdout.write("\n")
    return "".join(buf)


def call_openai(prompt: str) -> str:
    import requests

    headers = {
        "Authorization": f"Bearer {API_KEY}",
        "Content-Type": "application/json",
    }
    messages = []
    if PERSONA:
        messages.append({"role": "system", "content": PERSONA})
    messages.append({"role": "user", "content": prompt})
    payload = {"model": MODEL or "gpt-5", "messages": messages, "stream": True}

    buf: list[str] = []
    with requests.post(
        "https://api.openai.com/v1/chat/completions",
        headers=headers,
        json=payload,
        stream=True,
        timeout=180,
    ) as r:
        r.raise_for_status()
        for line in r.iter_lines():
            if not line or not line.startswith(b"data: "):
                continue
            data = line[6:]
            if data == b"[DONE]":
                break
            try:
                obj = json.loads(data)
            except json.JSONDecodeError:
                continue
            choices = obj.get("choices") or [{}]
            delta = choices[0].get("delta", {}).get("content", "")
            if delta:
                _stream_print(delta, buf)
    sys.stdout.write("\n")
    return "".join(buf)


BACKENDS = {"ollama": call_ollama, "claude": call_claude, "openai": call_openai}


# ── CLI ───────────────────────────────────────────────────────────────
def main() -> int:
    parser = argparse.ArgumentParser(
        prog="claw",
        description="Tiny cross-device chat agent with Obsidian memory.",
    )
    parser.add_argument("prompt", nargs="*", help="prompt text (or read from stdin)")
    parser.add_argument("--backend", help="override CLAW_BACKEND")
    parser.add_argument("--model", help="override CLAW_MODEL")
    parser.add_argument("--no-save", action="store_true", help="don't append to vault")
    parser.add_argument("--info", action="store_true", help="print current config and exit")
    args = parser.parse_args()

    global BACKEND, MODEL
    if args.backend:
        BACKEND = args.backend.lower()
    if args.model:
        MODEL = args.model

    if args.info:
        print(
            f"backend = {BACKEND}\n"
            f"model   = {MODEL}\n"
            f"endpoint= {ENDPOINT}\n"
            f"vault   = {VAULT or '(not set — notes will NOT be saved)'}\n"
            f"persona = {'(set)' if PERSONA else '(none)'}\n"
            f"api_key = {'(set)' if API_KEY else '(none)'}"
        )
        return 0

    prompt = " ".join(args.prompt).strip()
    if not prompt and not sys.stdin.isatty():
        prompt = sys.stdin.read().strip()
    if not prompt:
        parser.print_usage()
        return 2

    fn = BACKENDS.get(BACKEND)
    if fn is None:
        print(f"[claw] unknown backend: {BACKEND}", file=sys.stderr)
        return 2

    try:
        response = fn(prompt)
    except KeyboardInterrupt:
        print("\n[claw] interrupted", file=sys.stderr)
        return 130
    except Exception as exc:
        print(f"\n[claw] {BACKEND} error: {exc}", file=sys.stderr)
        return 1

    if not args.no_save:
        path = _append_to_vault(prompt, response, MODEL, BACKEND)
        if path is not None:
            print(f"[claw] appended → {path}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
