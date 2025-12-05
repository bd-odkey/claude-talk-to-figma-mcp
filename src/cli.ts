#!/usr/bin/env node

/**
 * CLI tool for creating Figma designs directly from schema files
 * Usage: bun run cli <schema-file-path> <channel-id>
 */

import fs from 'fs';
import path from 'path';
import { sendCommandToFigma, joinChannel, connectToFigma } from './talk_to_figma_mcp/utils/websocket.js';
import { validateSchemaDesign, processSchemaDesign } from './talk_to_figma_mcp/utils/schema-processor.js';


// Main CLI function
async function main() {
  const args = process.argv.slice(2);

  if (args.length < 2) {
    console.log(`
Usage: bun run cli <schema-file-path> <channel-id>

Examples:
  bun run cli test/mocks/login-page.json nemdnfei
  bun run cli test/mocks/dashboard-page.json my-channel-123

Arguments:
  schema-file-path  Path to the JSON schema file
  channel-id        Figma channel ID to connect to
`);
    process.exit(1);
  }

  const [schemaPath, channelId] = args;

  // Resolve the schema file path
  const fullPath = path.resolve(schemaPath);

  if (!fs.existsSync(fullPath)) {
    console.error(`❌ Schema file not found: ${fullPath}`);
    process.exit(1);
  }

  try {
    // Read and parse the schema file
    console.log(`📖 Reading schema file: ${fullPath}`);
    const schemaContent = fs.readFileSync(fullPath, 'utf-8');
    const design = JSON.parse(schemaContent);

    // Validate the design structure
    console.log(`🔍 Validating schema structure...`);
    const validation = validateSchemaDesign(design);
    if (!validation.valid) {
      console.error(`❌ Invalid schema structure: ${validation.errors.join(", ")}`);
      process.exit(1);
    }
    console.log(`✅ Schema validation passed`);

    // Initialize WebSocket connection to Figma
    console.log(`🔗 Initializing WebSocket connection to Figma...`);
    connectToFigma();

    // Wait for connection to establish
    console.log(`⏳ Waiting for WebSocket connection to establish...`);
    await new Promise(resolve => setTimeout(resolve, 3000));
    console.log(`✅ WebSocket connection established`);

    // Connect to the specific channel
    console.log(`🔗 Connecting to Figma channel: ${channelId}`);
    await joinChannel(channelId);
    console.log(`✅ Connected to channel: ${channelId}`);

    // Wait a moment for channel connection to stabilize
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Process the design
    console.log(`🚀 Starting design creation...`);
    const result = await processSchemaDesign(design, {
      verbose: true,
      onProgress: (message) => console.log(message)
    });

    if (result.success) {
      console.log(`\n📋 Created Nodes:`);
      result.createdNodes.forEach(node => {
        console.log(`  • ${node.name} (ID: ${node.id}) - ${node.type}`);
      });
      console.log(`\n🎯 Root Frame ID: ${result.rootFrameId}`);
    }

    process.exit(result.success ? 0 : 1);

  } catch (error) {
    console.error(`❌ Error:`, error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

// Handle process termination
process.on('SIGINT', () => {
  console.log('\n👋 Interrupted by user');
  process.exit(1);
});

process.on('SIGTERM', () => {
  console.log('\n👋 Terminated');
  process.exit(1);
});

// Run the CLI
main().catch(error => {
  console.error(`❌ Unexpected error:`, error);
  process.exit(1);
});