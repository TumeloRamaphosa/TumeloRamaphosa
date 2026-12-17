import { v4 as uuidv4 } from 'uuid';
import { OctopodaOS } from '../core/octopoda';

export interface NetworkNode {
  id: string;
  name: string;
  address: string;
  port: number;
  environment: 'termux' | 'omnilaunch' | 'droid-desk' | 'vm' | 'local';
  status: 'online' | 'offline';
  peers: string[];
  createdAt: Date;
  lastSeen?: Date;
}

export class NetworkManager {
  private nodes: Map<string, NetworkNode> = new Map();
  private connections: Map<string, Set<string>> = new Map();
  private os: OctopodaOS;
  private primaryNode: string | null = null;

  constructor(os: OctopodaOS) {
    this.os = os;
    this.loadNodes();
  }

  private loadNodes(): void {
    const config = this.os.getConfig();
    for (const nodeData of config.nodes || []) {
      this.nodes.set(nodeData.id, nodeData);
      this.connections.set(nodeData.id, new Set(nodeData.peers || []));
    }
    this.primaryNode = config.network?.primaryNode || null;
  }

  public async addNode(config: {
    name: string;
    address?: string;
    port?: number;
    environment: NetworkNode['environment'];
  }): Promise<NetworkNode> {
    const node: NetworkNode = {
      id: uuidv4(),
      ...config,
      address: config.address || 'localhost',
      port: config.port || 3000,
      status: 'offline',
      peers: [],
      createdAt: new Date(),
    };

    this.nodes.set(node.id, node);
    this.connections.set(node.id, new Set());
    this.persistNodes();

    // Try to connect
    await this.pingNode(node.id);

    return node;
  }

  public async getNode(id: string): Promise<NetworkNode | null> {
    return this.nodes.get(id) || null;
  }

  public async listNodes(): Promise<NetworkNode[]> {
    return Array.from(this.nodes.values());
  }

  public async connect(nodeAId: string, nodeBId: string): Promise<void> {
    const nodeA = this.nodes.get(nodeAId);
    const nodeB = this.nodes.get(nodeBId);

    if (!nodeA || !nodeB) {
      throw new Error('One or both nodes not found');
    }

    // Create bidirectional connection
    this.connections.get(nodeAId)?.add(nodeBId);
    this.connections.get(nodeBId)?.add(nodeAId);

    nodeA.peers.push(nodeBId);
    nodeB.peers.push(nodeAId);

    this.persistNodes();

    // Establish network link
    await this.establishLink(nodeAId, nodeBId);
  }

  public async getTopology(): Promise<any> {
    const nodes = Array.from(this.nodes.values()).map(node => ({
      id: node.id,
      name: node.name,
      environment: node.environment,
      status: node.status,
    }));

    const links = [];
    for (const [from, toSet] of this.connections) {
      for (const to of toSet) {
        links.push({ from, to });
      }
    }

    return { nodes, links };
  }

  public async pingNode(nodeId: string): Promise<boolean> {
    const node = this.nodes.get(nodeId);
    if (!node) return false;

    try {
      const response = await fetch(
        `http://${node.address}:${node.port}/health`,
        { timeout: 5000 }
      );

      if (response.ok) {
        node.status = 'online';
        node.lastSeen = new Date();
        this.persistNodes();
        return true;
      }
    } catch (error) {
      node.status = 'offline';
    }

    this.persistNodes();
    return false;
  }

  public async sendCommand(nodeId: string, command: any): Promise<any> {
    const node = this.nodes.get(nodeId);
    if (!node) throw new Error(`Node ${nodeId} not found`);
    if (node.status !== 'online') throw new Error(`Node ${nodeId} is offline`);

    try {
      const response = await fetch(
        `http://${node.address}:${node.port}/api/command`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(command),
        }
      );

      return await response.json();
    } catch (error: any) {
      throw new Error(`Failed to send command to ${nodeId}: ${error.message}`);
    }
  }

  public async broadcast(command: any, excludeNodeId?: string): Promise<any> {
    const results: any = {};

    for (const [nodeId, node] of this.nodes) {
      if (excludeNodeId === nodeId) continue;
      if (node.status !== 'online') continue;

      try {
        results[nodeId] = await this.sendCommand(nodeId, command);
      } catch (error: any) {
        results[nodeId] = { error: error.message };
      }
    }

    return results;
  }

  private async establishLink(fromId: string, toId: string): Promise<void> {
    const from = this.nodes.get(fromId);
    const to = this.nodes.get(toId);

    if (!from || !to) return;

    // Create tunnel based on environment types
    if (from.environment === 'termux' && to.environment === 'omnilaunch') {
      await this.createTermuxOmnilaunchLink(from, to);
    } else if (from.environment === 'termux' && to.environment === 'droid-desk') {
      await this.createTermuxDroidDeskLink(from, to);
    } else if (from.environment === 'omnilaunch' && to.environment === 'vm') {
      await this.createOmnilaunchVMLink(from, to);
    } else {
      // Generic TCP/IP link
      await this.createTCPLink(from, to);
    }

    console.log(`Link established: ${from.name} <-> ${to.name}`);
  }

  private async createTermuxOmnilaunchLink(
    termux: NetworkNode,
    omni: NetworkNode
  ): Promise<void> {
    // Setup Termux -> OmniLauncher connection
    // Uses SSH tunneling or local network if on same device
    const command = {
      type: 'setup-link',
      from: { environment: 'termux', address: termux.address },
      to: { environment: 'omnilaunch', address: omni.address },
    };

    await this.sendCommand(termux.id, command);
  }

  private async createTermuxDroidDeskLink(
    termux: NetworkNode,
    droidDesk: NetworkNode
  ): Promise<void> {
    // Setup Termux -> Droid Desk connection
    const command = {
      type: 'setup-link',
      from: { environment: 'termux', address: termux.address },
      to: { environment: 'droid-desk', address: droidDesk.address },
    };

    await this.sendCommand(termux.id, command);
  }

  private async createOmnilaunchVMLink(
    omni: NetworkNode,
    vm: NetworkNode
  ): Promise<void> {
    // Setup OmniLauncher -> VM connection
    const command = {
      type: 'setup-link',
      from: { environment: 'omnilaunch', address: omni.address },
      to: { environment: 'vm', address: vm.address },
    };

    await this.sendCommand(omni.id, command);
  }

  private async createTCPLink(from: NetworkNode, to: NetworkNode): Promise<void> {
    // Generic TCP/IP link setup
    const command = {
      type: 'setup-tcp-link',
      peer: { id: to.id, address: to.address, port: to.port },
    };

    await this.sendCommand(from.id, command);
  }

  private persistNodes(): void {
    const config = this.os.getConfig();
    config.nodes = Array.from(this.nodes.values());
    config.network = { primaryNode: this.primaryNode };
    this.os.updateConfig(config);
  }
}
