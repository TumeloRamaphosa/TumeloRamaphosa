#!/usr/bin/env node

import { Command } from 'commander';
import { AgentManager } from './src/agents/manager';
import { LLMBackend } from './src/llm/backend';
import { NetworkNode } from './src/network/node';
import { OctopodaOS } from './src/core/octopoda';

const program = new Command();
const os = new OctopodaOS();

program
  .name('octopoda')
  .description('Distributed Multi-Agent OS CLI')
  .version('1.0.0');

// Agent Commands
program
  .command('agent:list')
  .description('List all agents')
  .action(async () => {
    const agents = await os.agents.list();
    console.table(agents.map(a => ({ name: a.name, status: a.status, type: a.type })));
  });

program
  .command('agent:create <name>')
  .description('Create a new agent')
  .option('-t, --type <type>', 'Agent type (hermes, zero, ao-lite, pixel-bot)', 'hermes')
  .option('-m, --model <model>', 'LLM model backend')
  .action(async (name, options) => {
    const agent = await os.agents.create({
      name,
      type: options.type,
      model: options.model,
    });
    console.log(`✓ Agent created: ${agent.id}`);
  });

program
  .command('agent:start <id>')
  .description('Start an agent')
  .action(async (id) => {
    await os.agents.start(id);
    console.log(`✓ Agent started: ${id}`);
  });

program
  .command('agent:stop <id>')
  .description('Stop an agent')
  .action(async (id) => {
    await os.agents.stop(id);
    console.log(`✓ Agent stopped: ${id}`);
  });

program
  .command('agent:exec <id> <prompt>')
  .description('Execute a prompt on an agent')
  .action(async (id, prompt) => {
    const result = await os.agents.exec(id, prompt);
    console.log(result);
  });

// LLM Commands
program
  .command('llm:add <name>')
  .description('Add an LLM backend')
  .option('-t, --type <type>', 'Backend type (ollama, claude, codex)', 'ollama')
  .option('-e, --endpoint <endpoint>', 'API endpoint')
  .option('-k, --key <key>', 'API key')
  .action(async (name, options) => {
    const backend = await os.llm.add({
      name,
      type: options.type,
      endpoint: options.endpoint,
      apiKey: options.key,
    });
    console.log(`✓ LLM backend added: ${backend.id}`);
  });

program
  .command('llm:list')
  .description('List LLM backends')
  .action(async () => {
    const backends = await os.llm.list();
    console.table(backends.map(b => ({ name: b.name, type: b.type, status: b.status })));
  });

program
  .command('llm:test <name>')
  .description('Test an LLM backend')
  .action(async (name) => {
    const result = await os.llm.test(name);
    console.log(result);
  });

// Network Commands
program
  .command('network:node:add <name>')
  .description('Add a network node')
  .option('-a, --address <address>', 'Node address/IP')
  .option('-p, --port <port>', 'Node port', '3000')
  .option('-e, --environment <env>', 'Environment (termux, omnilaunch, droid-desk, vm)', 'local')
  .action(async (name, options) => {
    const node = await os.network.addNode({
      name,
      address: options.address,
      port: parseInt(options.port),
      environment: options.environment,
    });
    console.log(`✓ Node added: ${node.id}`);
  });

program
  .command('network:nodes')
  .description('List network nodes')
  .action(async () => {
    const nodes = await os.network.listNodes();
    console.table(nodes.map(n => ({ name: n.name, address: n.address, status: n.status })));
  });

program
  .command('network:connect <nodeA> <nodeB>')
  .description('Connect two nodes')
  .action(async (nodeA, nodeB) => {
    await os.network.connect(nodeA, nodeB);
    console.log(`✓ Nodes connected: ${nodeA} <-> ${nodeB}`);
  });

program
  .command('network:topology')
  .description('Show network topology')
  .action(async () => {
    const topology = await os.network.getTopology();
    console.log(JSON.stringify(topology, null, 2));
  });

// System Commands
program
  .command('system:deploy')
  .description('Deploy entire system across all nodes')
  .option('-c, --config <config>', 'Deployment config file')
  .action(async (options) => {
    console.log('Deploying system...');
    await os.deploy(options.config);
    console.log('✓ System deployed');
  });

program
  .command('system:status')
  .description('Get system status')
  .action(async () => {
    const status = await os.getStatus();
    console.log(JSON.stringify(status, null, 2));
  });

program
  .command('system:config')
  .description('Get system configuration')
  .action(async () => {
    const config = await os.getConfig();
    console.log(JSON.stringify(config, null, 2));
  });

// Antigravity Commands
program
  .command('antigravity:connect')
  .description('Connect to Antigravity')
  .option('-e, --endpoint <endpoint>', 'Antigravity endpoint')
  .action(async (options) => {
    await os.antigravity.connect(options.endpoint);
    console.log('✓ Connected to Antigravity');
  });

program
  .command('antigravity:orchestrate')
  .description('Start Antigravity orchestration')
  .action(async () => {
    await os.antigravity.startOrchestration();
    console.log('✓ Antigravity orchestration started');
  });

// Parse and execute
program.parse(process.argv);
