# claw

A tiny cross-device chat/coding agent for the Studex mesh. One file, one
process per shell, three backends in one tool.

```
claw "fix this traceback: ..."
echo "summarise this" | claw
claw --backend claude --model claude-opus-4-7 "draft the release notes"
claw --info
```

## Why this exists

OpenClaw's TUI+gateway model is nice when it works, but on Android/Termux the
gateway daemon is fragile (`ECONNREFUSED 127.0.0.1:18789` on first run is
common). `claw` is the inverse: **no gateway, no daemon, one Python file**.
It still writes to the same Obsidian vault and talks to the same Ollama
server, so it slots into the mesh without changing anything else.

## What it does

- Reads a prompt from args or stdin.
- Streams the response from one of three backends (Ollama, Claude, OpenAI).
- Appends every exchange to today's Obsidian daily note so your history
  survives across devices (via your Syncthing-synced vault).

## Install

Needs Python 3.9+ and the `requests` package.

```bash
# anywhere
pip install --user requests
chmod +x apps/claw/claw.py
ln -s "$(pwd)/apps/claw/claw.py" ~/.local/bin/claw      # add ~/.local/bin to PATH if needed
cp apps/claw/.env.example ~/.claw.env                   # then edit
```

### Termux (Pixel / Samsung)

```bash
pkg install python
pip install requests
# then the same symlink + ~/.claw.env as above.
# For a shared Ollama over Tailscale, set CLAW_ENDPOINT=http://<mac-mini-tailnet-ip>:11434
```

### macOS (Mac mini)

```bash
brew install python
pip3 install --user requests
# ~/.local/bin or /opt/homebrew/bin — symlink claw.py in whichever is on your PATH.
```

### Bazzite

```bash
brew install python@3.12
pip install --user requests
# symlink claw.py as usual; Homebrew's python is on PATH out of the box.
```

## Configure

Copy `.env.example` to `~/.claw.env` and fill in:

| Var | What |
|---|---|
| `CLAW_BACKEND` | `ollama` / `claude` / `openai` |
| `CLAW_MODEL` | e.g. `qwen2.5:32b`, `claude-opus-4-7`, `gpt-5` |
| `CLAW_ENDPOINT` | Ollama base URL — local (`http://127.0.0.1:11434`) or Tailscale (`http://100.x.x.x:11434`) or Cloud (`https://ollama.com/api`) |
| `CLAW_API_KEY` | required for `claude` / `openai` / Ollama Cloud |
| `CLAW_VAULT` | path to your Obsidian vault; omit to skip saving |
| `CLAW_PERSONA` | optional system prompt |

## Fit with the mesh

```
Pixel (Termux)  ─┐
Samsung (Termux)─┼──► Ollama server on Mac mini (shared via Tailscale)
Lenovo          ─┘             │
Mac mini        ─────── reads ─┘
                 │
                 └─► ~/vault (Obsidian)
                       │
                       └── Syncthing ── same vault on every device
```

Every device runs `claw`. Conversations end up as markdown in your vault;
Syncthing fans them out. No central server, no gateway, no state to lose.

## What it isn't

- A TUI. Just a CLI that streams to stdout. Pipe it into `less`, `fzf`, or
  anything else.
- A persistent-conversation agent. Each call is independent. The daily note
  IS the conversation history — read it back in your next prompt if you want
  continuity.
- A tool-use framework. If you need code execution, file edits, MCP tools —
  use full Claude Code or the official Claude app. This is the lightweight
  fallback for when you're on your phone with nothing else.
