import { AgentManager } from '../agents/manager';
import { LLMBackend } from '../llm/backend';
import { NetworkManager } from '../network/manager';
import { AntigravityManager } from '../antigravity/manager';
import * as fs from 'fs';
import * as path from 'path';

export class OctopodaOS {
  public agents: AgentManager;
  public llm: LLMBackend;
  public network: NetworkManager;
  public antigravity: AntigravityManager;
  private configPath: string;
  private config: any;

  constructor(configDir: string = '~/.octopoda') {
    this.configPath = path.expand(configDir);
    this.ensureConfigDir();
    this.loadConfig();

    this.agents = new AgentManager(this);
    this.llm = new LLMBackend(this);
    this.network = new NetworkManager(this);
    this.antigravity = new AntigravityManager(this);
  }

  private ensureConfigDir(): void {
    if (!fs.existsSync(this.configPath)) {
      fs.mkdirSync(this.configPath, { recursive: true });
    }
  }

  private loadConfig(): void {
    const configFile = path.join(this.configPath, 'config.json');
    if (fs.existsSync(configFile)) {
      this.config = JSON.parse(fs.readFileSync(configFile, 'utf-8'));
    } else {
      this.config = this.getDefaultConfig();
      this.saveConfig();
    }
  }

  private getDefaultConfig(): any {
    return {
      version: '1.0.0',
      nodes: [],
      agents: [],
      llmBackends: [],
      network: {
        primaryNode: null,
        peers: [],
      },
      antigravity: {
        enabled: false,
        endpoint: null,
      },
    };
  }

  private saveConfig(): void {
    const configFile = path.join(this.configPath, 'config.json');
    fs.writeFileSync(configFile, JSON.stringify(this.config, null, 2));
  }

  public getConfig(): any {
    return this.config;
  }

  public updateConfig(updates: any): void {
    this.config = { ...this.config, ...updates };
    this.saveConfig();
  }

  public async getStatus(): Promise<any> {
    return {
      nodes: await this.network.listNodes(),
      agents: await this.agents.list(),
      llmBackends: await this.llm.list(),
      antigravity: {
        connected: this.antigravity.isConnected(),
      },
      timestamp: new Date().toISOString(),
    };
  }

  public async deploy(configFile?: string): Promise<void> {
    // Load deployment config if provided
    if (configFile) {
      const deployConfig = JSON.parse(
        fs.readFileSync(configFile, 'utf-8')
      );

      // Deploy nodes
      for (const node of deployConfig.nodes || []) {
        await this.network.addNode(node);
      }

      // Deploy LLM backends
      for (const backend of deployConfig.llmBackends || []) {
        await this.llm.add(backend);
      }

      // Deploy agents
      for (const agent of deployConfig.agents || []) {
        await this.agents.create(agent);
      }

      // Connect nodes
      for (const connection of deployConfig.connections || []) {
        await this.network.connect(connection.from, connection.to);
      }

      // Connect to Antigravity if configured
      if (deployConfig.antigravity?.enabled) {
        await this.antigravity.connect(deployConfig.antigravity.endpoint);
      }
    }
  }
}
