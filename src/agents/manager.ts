import { v4 as uuidv4 } from 'uuid';
import { OctopodaOS } from '../core/octopoda';

export interface Agent {
  id: string;
  name: string;
  type: 'hermes' | 'zero' | 'ao-lite' | 'pixel-bot';
  status: 'idle' | 'running' | 'stopped';
  model?: string;
  node?: string;
  createdAt: Date;
  lastSeen?: Date;
}

export class AgentManager {
  private agents: Map<string, Agent> = new Map();
  private os: OctopodaOS;

  constructor(os: OctopodaOS) {
    this.os = os;
    this.loadAgents();
  }

  private loadAgents(): void {
    const config = this.os.getConfig();
    for (const agentData of config.agents || []) {
      this.agents.set(agentData.id, agentData);
    }
  }

  public async create(config: {
    name: string;
    type: Agent['type'];
    model?: string;
    node?: string;
  }): Promise<Agent> {
    const agent: Agent = {
      id: uuidv4(),
      ...config,
      status: 'idle',
      createdAt: new Date(),
    };

    this.agents.set(agent.id, agent);
    this.persistAgents();

    // Deploy to node if specified
    if (config.node) {
      await this.deployToNode(agent.id, config.node);
    }

    return agent;
  }

  public async list(): Promise<Agent[]> {
    return Array.from(this.agents.values());
  }

  public async get(id: string): Promise<Agent | null> {
    return this.agents.get(id) || null;
  }

  public async start(id: string): Promise<void> {
    const agent = this.agents.get(id);
    if (!agent) throw new Error(`Agent ${id} not found`);

    agent.status = 'running';
    agent.lastSeen = new Date();
    this.persistAgents();

    // Start agent process based on type
    await this.startAgentProcess(agent);
  }

  public async stop(id: string): Promise<void> {
    const agent = this.agents.get(id);
    if (!agent) throw new Error(`Agent ${id} not found`);

    agent.status = 'stopped';
    this.persistAgents();

    // Stop agent process
    await this.stopAgentProcess(agent);
  }

  public async exec(id: string, prompt: string): Promise<any> {
    const agent = this.agents.get(id);
    if (!agent) throw new Error(`Agent ${id} not found`);
    if (agent.status !== 'running') throw new Error(`Agent ${id} is not running`);

    // Route to appropriate LLM backend
    const backend = agent.model || 'default';
    const llm = this.os.llm;

    return await llm.execute(backend, prompt, {
      agentId: id,
      agentType: agent.type,
    });
  }

  public async deployToNode(agentId: string, nodeId: string): Promise<void> {
    const agent = this.agents.get(agentId);
    if (!agent) throw new Error(`Agent ${agentId} not found`);

    const node = await this.os.network.getNode(nodeId);
    if (!node) throw new Error(`Node ${nodeId} not found`);

    agent.node = nodeId;
    this.persistAgents();

    // Send deployment command to node
    await this.os.network.sendCommand(nodeId, {
      type: 'deploy-agent',
      agent: agent,
    });
  }

  private async startAgentProcess(agent: Agent): Promise<void> {
    // Implementation depends on agent type
    switch (agent.type) {
      case 'hermes':
        await this.startHermesAgent(agent);
        break;
      case 'zero':
        await this.startZeroAgent(agent);
        break;
      case 'ao-lite':
        await this.startAOLiteAgent(agent);
        break;
      case 'pixel-bot':
        await this.startPixelBotAgent(agent);
        break;
    }
  }

  private async stopAgentProcess(agent: Agent): Promise<void> {
    // Implementation depends on agent type
    // Placeholder for actual stop logic
    console.log(`Stopping ${agent.type} agent: ${agent.id}`);
  }

  private async startHermesAgent(agent: Agent): Promise<void> {
    console.log(`Starting Hermes agent: ${agent.id}`);
    // Hermes-specific initialization
  }

  private async startZeroAgent(agent: Agent): Promise<void> {
    console.log(`Starting Agent Zero: ${agent.id}`);
    // Agent Zero-specific initialization
  }

  private async startAOLiteAgent(agent: Agent): Promise<void> {
    console.log(`Starting AO Lite agent: ${agent.id}`);
    // AO Lite-specific initialization
  }

  private async startPixelBotAgent(agent: Agent): Promise<void> {
    console.log(`Starting Pixel Bot agent: ${agent.id}`);
    // Pixel Bot-specific initialization
  }

  private persistAgents(): void {
    const config = this.os.getConfig();
    config.agents = Array.from(this.agents.values());
    this.os.updateConfig(config);
  }
}
