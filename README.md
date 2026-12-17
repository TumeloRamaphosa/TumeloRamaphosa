# Octopoda OS - Distributed Multi-Agent Operating System

A comprehensive CLI for orchestrating multiple AI agents across diverse environments (Termux, OmniLauncher, Droid Desk, VMs) with support for Ollama, Claude, and Codex LLM backends.

## Quick Start

### 1. Add Nodes
```bash
octopoda network:node:add termux-primary --environment termux
octopoda network:node:add omalauncher --environment omnilaunch
octopoda network:node:add droid-desk --environment droid-desk
```

### 2. Configure LLM Backends
```bash
octopoda llm:add ollama-local --type ollama --endpoint http://localhost:11434
octopoda llm:add claude-main --type claude --key $CLAUDE_API_KEY
```

### 3. Create Agents
```bash
octopoda agent:create hermes --type hermes --model ollama-local
octopoda agent:create agent-zero --type zero --model claude-main
octopoda agent:create pixel-bot --type pixel-bot --model claude-main
```

### 4. Connect Nodes
```bash
octopoda network:connect termux-primary omalauncher
octopoda network:connect termux-primary droid-desk
```

### 5. Deploy
```bash
octopoda system:deploy --config example-deployment.json
octopoda system:status
```

## Commands

### Network
- `network:node:add <name>` - Add network node
- `network:nodes` - List nodes
- `network:connect <nodeA> <nodeB>` - Connect nodes
- `network:topology` - Show topology

### Agents
- `agent:create <name>` - Create agent
- `agent:list` - List agents
- `agent:start <id>` - Start agent
- `agent:stop <id>` - Stop agent
- `agent:exec <id> <prompt>` - Execute on agent

### LLM
- `llm:add <name>` - Add LLM backend
- `llm:list` - List backends
- `llm:test <name>` - Test backend

### System
- `system:deploy` - Deploy system
- `system:status` - Get status
- `system:config` - Get config

### Antigravity
- `antigravity:connect` - Connect orchestrator
- `antigravity:orchestrate` - Start coordination

## Agents
- **Hermes**: General reasoning agent
- **Agent Zero**: Zero framework agent
- **AO Lite**: AO Lite variant
- **Pixel Bot**: Google Pixel bot

## LLM Backends
- Ollama (local/cloud)
- Claude API
- Codex

## Environments
- Termux (Android terminal)
- OmniLauncher (Android launcher)
- Droid Desk (Android desktop/VM)
- VMs (Local/Cloud)

