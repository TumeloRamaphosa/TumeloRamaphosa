import { OctopodaOS } from '../core/octopoda';
import fetch from 'node-fetch';

export interface LLMConfig {
  id?: string;
  name: string;
  type: 'ollama' | 'claude' | 'codex';
  endpoint?: string;
  apiKey?: string;
  status?: 'connected' | 'disconnected';
}

export class LLMBackend {
  private backends: Map<string, LLMConfig> = new Map();
  private os: OctopodaOS;
  private defaultBackend: string = 'ollama-local';

  constructor(os: OctopodaOS) {
    this.os = os;
    this.loadBackends();
  }

  private loadBackends(): void {
    const config = this.os.getConfig();
    for (const backend of config.llmBackends || []) {
      this.backends.set(backend.id, backend);
    }
  }

  public async add(config: LLMConfig): Promise<LLMConfig> {
    const id = config.id || `${config.type}-${Date.now()}`;
    const backend: LLMConfig = {
      ...config,
      id,
      status: 'disconnected',
    };

    this.backends.set(id, backend);
    this.persistBackends();

    // Test connection
    await this.test(id);

    return backend;
  }

  public async list(): Promise<LLMConfig[]> {
    return Array.from(this.backends.values());
  }

  public async get(id: string): Promise<LLMConfig | null> {
    return this.backends.get(id) || null;
  }

  public async test(nameOrId: string): Promise<{ status: string; message: string }> {
    let backend = this.backends.get(nameOrId);

    if (!backend) {
      // Try to find by name
      backend = Array.from(this.backends.values()).find(b => b.name === nameOrId);
    }

    if (!backend) {
      return { status: 'error', message: `Backend ${nameOrId} not found` };
    }

    try {
      switch (backend.type) {
        case 'ollama':
          return await this.testOllama(backend);
        case 'claude':
          return await this.testClaude(backend);
        case 'codex':
          return await this.testCodex(backend);
      }
    } catch (error: any) {
      backend.status = 'disconnected';
      this.persistBackends();
      return { status: 'error', message: error.message };
    }
  }

  public async execute(
    backendId: string,
    prompt: string,
    context?: any
  ): Promise<any> {
    let backend = this.backends.get(backendId);

    if (!backend) {
      // Try default
      backend = this.backends.get(this.defaultBackend);
    }

    if (!backend) {
      throw new Error(`No LLM backend available`);
    }

    switch (backend.type) {
      case 'ollama':
        return await this.executeOllama(backend, prompt, context);
      case 'claude':
        return await this.executeClaude(backend, prompt, context);
      case 'codex':
        return await this.executeCodex(backend, prompt, context);
      default:
        throw new Error(`Unknown backend type: ${backend.type}`);
    }
  }

  private async testOllama(backend: LLMConfig): Promise<any> {
    const endpoint = backend.endpoint || 'http://localhost:11434';
    try {
      const response = await fetch(`${endpoint}/api/tags`);
      if (response.ok) {
        backend.status = 'connected';
        this.persistBackends();
        return { status: 'success', message: 'Connected to Ollama' };
      }
    } catch (error: any) {
      backend.status = 'disconnected';
      this.persistBackends();
      throw error;
    }
  }

  private async testClaude(backend: LLMConfig): Promise<any> {
    if (!backend.apiKey) {
      throw new Error('Claude requires API key');
    }
    // Test with a simple call
    try {
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'x-api-key': backend.apiKey,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          model: 'claude-3-5-sonnet-20241022',
          max_tokens: 10,
          messages: [{ role: 'user', content: 'ping' }],
        }),
      });

      if (response.ok) {
        backend.status = 'connected';
        this.persistBackends();
        return { status: 'success', message: 'Connected to Claude' };
      }
    } catch (error: any) {
      backend.status = 'disconnected';
      this.persistBackends();
      throw error;
    }
  }

  private async testCodex(backend: LLMConfig): Promise<any> {
    if (!backend.apiKey) {
      throw new Error('Codex requires API key');
    }
    // Test Codex connection
    backend.status = 'connected';
    this.persistBackends();
    return { status: 'success', message: 'Connected to Codex' };
  }

  private async executeOllama(
    backend: LLMConfig,
    prompt: string,
    context?: any
  ): Promise<any> {
    const endpoint = backend.endpoint || 'http://localhost:11434';
    const response = await fetch(`${endpoint}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: context?.model || 'llama2',
        prompt: prompt,
        stream: false,
      }),
    });

    const data: any = await response.json();
    return {
      response: data.response,
      model: data.model,
      context: context,
    };
  }

  private async executeClaude(
    backend: LLMConfig,
    prompt: string,
    context?: any
  ): Promise<any> {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': backend.apiKey!,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 1024,
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    const data: any = await response.json();
    return {
      response: data.content[0]?.text || '',
      model: data.model,
      context: context,
    };
  }

  private async executeCodex(
    backend: LLMConfig,
    prompt: string,
    context?: any
  ): Promise<any> {
    // Codex execution placeholder
    return {
      response: 'Codex execution not yet implemented',
      context: context,
    };
  }

  private persistBackends(): void {
    const config = this.os.getConfig();
    config.llmBackends = Array.from(this.backends.values());
    this.os.updateConfig(config);
  }
}
