#!/usr/bin/env node

/**
 * CLI script to export Figma components and design system to RAG-ready JSON
 * Usage: bun run export-rag <channel-id> [output-file]
 */

import fs from 'fs';
import path from 'path';
import { joinChannel, connectToFigma } from './talk_to_figma_mcp/utils/websocket.js';
import { exportFigmaToRAG, generateRAGSummary } from './talk_to_figma_mcp/utils/rag-exporter.js';

// CLI wrapper
async function main() {
  const args = process.argv.slice(2);

  if (args.length < 1) {
    console.log(`
Usage: bun run export-rag <channel-id> [output-file]

Examples:
  bun run export-rag nemdnfei
  bun run export-rag nemdnfei ./exports/design-system.json

Arguments:
  channel-id    Figma channel ID to connect to (required)
  output-file   Path to save the JSON file (optional)
                Default: figma-rag-export-{timestamp}.json
`);
    process.exit(1);
  }

  const [channelId, outputPath] = args;

  try {
    // Initialize WebSocket connection to Figma
    console.log('🔗 Initializing WebSocket connection to Figma...');
    connectToFigma();

    // Wait for connection to establish
    console.log('⏳ Waiting for WebSocket connection to establish...');
    await new Promise(resolve => setTimeout(resolve, 3000));
    console.log('✅ WebSocket connection established');

    // Connect to the specific channel
    console.log(`🔗 Connecting to Figma channel: ${channelId}`);
    await joinChannel(channelId);
    console.log(`✅ Connected to channel: ${channelId}`);

    // Wait a moment for channel connection to stabilize
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Use the externalized export function
    const result = await exportFigmaToRAG({
      verbose: true,
      onProgress: (message) => console.log(message)
    });

    if (result.success && result.data) {
      // Save to JSON file
      const output = outputPath || `figma-rag-export-${Date.now()}.json`;
      const fullPath = path.resolve(output);

      console.log(`💾 Saving to ${fullPath}...`);
      fs.writeFileSync(fullPath, JSON.stringify(result.data, null, 2), 'utf-8');

      console.log('✅ Export completed successfully!');
      console.log(`📄 Output file: ${fullPath}`);

      // Print summary
      console.log('\n' + generateRAGSummary(result.data));
    } else {
      console.error('❌ Export failed:', result.message);
      process.exit(1);
    }

    process.exit(0);

  } catch (error) {
    console.error('❌ Unexpected error:', error);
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

// Run the script
main().catch(error => {
  console.error('❌ Unexpected error:', error);
  process.exit(1);
});