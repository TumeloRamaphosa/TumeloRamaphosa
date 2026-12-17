import { OctopodaOS } from '../core/octopoda';

export interface OrchestrationTask {
  id: string;
  type: 'coordinate' | 'sync' | 'optimize' | 'deploy';
  agents: string[];
  status: 'pending' | 'running' | 'completed' | 'failed';
  createdAt: Date;
  result?: any;
}

export class AntigravityManager {
  private os: OctopodaOS;
  private endpoint: string | null = null;
  private isConnected: boolean = false;
  private tasks: Map<string, OrchestrationTask> = new Map();
  private orchestrationActive: boolean = false;

  constructor(os: OctopodaOS) {
    this.os = os;
  }

  public async connect(endpoint?: string): Promise<void> {
    this.endpoint = endpoint || 'http://localhost:3001';

    try {
      const response = await fetch(`${this.endpoint}/health`);
      if (response.ok) {
        this.isConnected = true;
        const config = this.os.getConfig();
        config.antigravity = {
          enabled: true,
          endpoint: this.endpoint,
        };
        this.os.updateConfig(config);
        console.log(`Connected to Antigravity at ${this.endpoint}`);
      }
    } catch (error: any) {
      throw new Error(`Failed to connect to Antigravity: ${error.message}`);
    }
  }

  public isConnected(): boolean {
    return this.isConnected;
  }

  public async startOrchestration(): Promise<void> {
    if (!this.isConnected) {
      throw new Error('Not connected to Antigravity');
    }

    this.orchestrationActive = true;

    // Start continuous coordination
    this.monitorAndCoordinate();
  }

  public async stopOrchestration(): Promise<void> {
    this.orchestrationActive = false;
  }

  public async createTask(
    type: OrchestrationTask['type'],
    agentIds: string[]
  ): Promise<OrchestrationTask> {
    const task: OrchestrationTask = {
      id: `task-${Date.now()}`,
      type,
      agents: agentIds,
      status: 'pending',
      createdAt: new Date(),
    };

    this.tasks.set(task.id, task);

    // Send to Antigravity
    if (this.endpoint) {
      await fetch(`${this.endpoint}/api/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(task),
      });
    }

    return task;
  }

  public async getTask(id: string): Promise<OrchestrationTask | null> {
    return this.tasks.get(id) || null;
  }

  public async listTasks(): Promise<OrchestrationTask[]> {
    return Array.from(this.tasks.values());
  }

  private async monitorAndCoordinate(): Promise<void> {
    while (this.orchestrationActive) {
      try {
        // Get system status
        const status = await this.os.getStatus();

        // Coordinate agents across nodes
        await this.coordinateAgents(status);

        // Optimize resource allocation
        await this.optimizeResources(status);

        // Sync state across network
        await this.syncNetworkState(status);

        // Wait before next cycle
        await new Promise(resolve => setTimeout(resolve, 5000));
      } catch (error: any) {
        console.error('Orchestration error:', error.message);
      }
    }
  }

  private async coordinateAgents(status: any): Promise<void> {
    // Coordinate agents across nodes
    const nodes = status.nodes || [];
    const agents = status.agents || [];

    for (const agent of agents) {
      if (agent.status === 'running') {
        // Check health
        const isHealthy = await this.checkAgentHealth(agent.id);
        if (!isHealthy) {
          console.log(`Agent ${agent.id} unhealthy, restarting...`);
          await this.os.agents.start(agent.id);
        }
      }
    }
  }

  private async optimizeResources(status: any): Promise<void> {
    // Load balance agents across nodes
    const nodes = status.nodes || [];
    const agents = status.agents || [];

    // Simple load balancing: redistribute agents to less busy nodes
    const nodeLoads = new Map<string, number>();

    for (const agent of agents) {
      if (agent.node) {
        nodeLoads.set(agent.node, (nodeLoads.get(agent.node) || 0) + 1);
      }
    }

    // Find busiest and least busy nodes
    let busiest = { nodeId: '', load: 0 };
    let leastBusy = { nodeId: '', load: Infinity };

    for (const [nodeId, load] of nodeLoads) {
      if (load > busiest.load) {
        busiest = { nodeId, load };
      }
      if (load < leastBusy.load) {
        leastBusy = { nodeId, load };
      }
    }

    // If imbalanced, trigger rebalancing
    if (busiest.load - leastBusy.load > 2) {
      await this.rebalanceAgents(busiest.nodeId, leastBusy.nodeId);
    }
  }

  private async syncNetworkState(status: any): Promise<void> {
    // Synchronize state across all nodes
    const nodes = status.nodes || [];

    const syncCommand = {
      type: 'sync-state',
      timestamp: new Date().toISOString(),
      systemStatus: status,
    };

    // Broadcast to all online nodes
    await this.os.network.broadcast(syncCommand);
  }

  private async checkAgentHealth(agentId: string): Promise<boolean> {
    try {
      const agent = await this.os.agents.get(agentId);
      if (!agent) return false;

      // Send health check to agent
      const response = await this.os.agents.exec(agentId, 'health_check');
      return response && response.status !== 'error';
    } catch (error) {
      return false;
    }
  }

  private async rebalanceAgents(
    fromNodeId: string,
    toNodeId: string
  ): Promise<void> {
    console.log(`Rebalancing agents from ${fromNodeId} to ${toNodeId}`);

    // Find agents on busy node
    const agents = await this.os.agents.list();
    const agentsToMove = agents
      .filter(a => a.node === fromNodeId)
      .slice(0, 1); // Move one agent

    for (const agent of agentsToMove) {
      console.log(`Moving agent ${agent.id} to ${toNodeId}`);
      await this.os.agents.deployToNode(agent.id, toNodeId);
    }
  }
}
