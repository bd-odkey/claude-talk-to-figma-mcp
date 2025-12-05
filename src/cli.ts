#!/usr/bin/env node

/**
 * CLI tool for creating Figma designs directly from schema files
 * Usage: bun run cli <schema-file-path> <channel-id>
 */

import fs from 'fs';
import path from 'path';
import { sendCommandToFigma, joinChannel, connectToFigma } from './talk_to_figma_mcp/utils/websocket.js';
import { validateSchemaDesign } from './talk_to_figma_mcp/utils/schema-processor.js';
import { logger } from './talk_to_figma_mcp/utils/logger.js';

// Color conversion helper
function hexToRgba(hex: string): { r: number; g: number; b: number; a: number } {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!result) {
    throw new Error(`Invalid HEX color: ${hex}`);
  }

  return {
    r: parseInt(result[1], 16) / 255,
    g: parseInt(result[2], 16) / 255,
    b: parseInt(result[3], 16) / 255,
    a: 1
  };
}

// Enhanced schema processing with better auto-layout support
async function processSchemaDesignCLI(design: any): Promise<{
  success: boolean;
  rootFrameId: string;
  createdNodes: Array<{ id: string; name: string; type: string }>;
  message: string;
}> {
  try {
    console.log(`🎨 Creating design: ${design.meta.name}`);
    console.log(`📐 Artboard size: ${design.meta.artboardSize.width}x${design.meta.artboardSize.height}`);

    // Create the root frame
    const rootFrame = await sendCommandToFigma("create_frame", {
      x: 0,
      y: 0,
      width: design.meta.artboardSize.width,
      height: design.meta.artboardSize.height,
      name: design.meta.name,
      fillColor: design.rootFrame.style?.fill?.[0]?.color
        ? hexToRgba(design.rootFrame.style.fill[0].color)
        : { r: 1, g: 1, b: 1, a: 1 }
    }) as { id: string; name: string };

    console.log(`✅ Created root frame: ${rootFrame.name} (ID: ${rootFrame.id})`);

    // Set auto-layout for root frame if specified
    if (design.rootFrame.layout?.enabled) {
      await sendCommandToFigma("set_auto_layout", {
        nodeId: rootFrame.id,
        layoutMode: design.rootFrame.layout.direction === "horizontal" ? "HORIZONTAL" : "VERTICAL",
        itemSpacing: design.rootFrame.layout.spacing || 0,
        paddingTop: design.rootFrame.layout.padding?.top || design.rootFrame.layout.padding?.vertical || design.rootFrame.layout.padding?.all || 0,
        paddingRight: design.rootFrame.layout.padding?.right || design.rootFrame.layout.padding?.horizontal || design.rootFrame.layout.padding?.all || 0,
        paddingBottom: design.rootFrame.layout.padding?.bottom || design.rootFrame.layout.padding?.vertical || design.rootFrame.layout.padding?.all || 0,
        paddingLeft: design.rootFrame.layout.padding?.left || design.rootFrame.layout.padding?.horizontal || design.rootFrame.layout.padding?.all || 0
      });
      console.log(`🔧 Set auto-layout for root frame: ${design.rootFrame.layout.direction}`);
    }

    const createdNodes = [{ id: rootFrame.id, name: rootFrame.name, type: "frame" }];
    let successCount = 1;

    // Process children
    if (design.rootFrame.children && design.rootFrame.children.length > 0) {
      console.log(`📦 Processing ${design.rootFrame.children.length} child elements...`);

      for (let i = 0; i < design.rootFrame.children.length; i++) {
        const child = design.rootFrame.children[i];
        console.log(`  ${i + 1}/${design.rootFrame.children.length} Creating: ${child.name} (${child.type})`);

        try {
          let result: { id: string; name: string } | null = null;

          if (child.type === "frame") {
            result = await sendCommandToFigma("create_frame", {
              x: child.style?.dimensions?.x || 0,
              y: child.style?.dimensions?.y || 0,
              width: child.style?.dimensions?.width || 100,
              height: child.style?.dimensions?.height || 100,
              name: child.name,
              parentId: rootFrame.id,
              fillColor: child.style?.fill?.[0]?.color ? hexToRgba(child.style.fill[0].color) : undefined,
              strokeColor: child.style?.stroke?.color ? hexToRgba(child.style.stroke.color) : undefined,
              strokeWeight: child.style?.stroke?.width
            }) as { id: string; name: string };

            // Set corner radius if specified
            if (child.style?.cornerRadius) {
              await sendCommandToFigma("set_corner_radius", {
                nodeId: result.id,
                radius: child.style.cornerRadius
              });
            }

            // Set auto-layout for child frame if specified
            if (child.layout?.enabled) {
              await sendCommandToFigma("set_auto_layout", {
                nodeId: result.id,
                layoutMode: child.layout.direction === "horizontal" ? "HORIZONTAL" : "VERTICAL",
                itemSpacing: child.layout.spacing || 0,
                paddingTop: child.layout.padding?.top || child.layout.padding?.vertical || child.layout.padding?.all || 0,
                paddingRight: child.layout.padding?.right || child.layout.padding?.horizontal || child.layout.padding?.all || 0,
                paddingBottom: child.layout.padding?.bottom || child.layout.padding?.vertical || child.layout.padding?.all || 0,
                paddingLeft: child.layout.padding?.left || child.layout.padding?.horizontal || child.layout.padding?.all || 0
              });
            }

          } else if (child.type === "text") {
            result = await sendCommandToFigma("create_text", {
              x: child.style?.dimensions?.x || 0,
              y: child.style?.dimensions?.y || 0,
              text: (child as any).content || "Text",
              name: child.name,
              parentId: rootFrame.id,
              fontColor: child.style?.fill?.[0]?.color ? hexToRgba(child.style.fill[0].color) : undefined
            }) as { id: string; name: string };

          } else if (child.type === "rectangle") {
            result = await sendCommandToFigma("create_rectangle", {
              x: child.style?.dimensions?.x || 0,
              y: child.style?.dimensions?.y || 0,
              width: child.style?.dimensions?.width || 100,
              height: child.style?.dimensions?.height || 100,
              name: child.name,
              parentId: rootFrame.id
            }) as { id: string; name: string };
          }

          if (result) {
            createdNodes.push({ id: result.id, name: result.name, type: child.type });
            successCount++;
            console.log(`    ✅ Created: ${result.name}`);

            // Process grandchildren for frames
            if (child.type === "frame" && (child as any).children) {
              console.log(`    📦 Processing ${(child as any).children.length} child elements...`);

              for (let j = 0; j < (child as any).children.length; j++) {
                const grandchild = (child as any).children[j];
                console.log(`      ${j + 1}/${(child as any).children.length} Creating: ${grandchild.name} (${grandchild.type})`);

                try {
                  let grandResult: { id: string; name: string } | null = null;

                  if (grandchild.type === "text") {
                    grandResult = await sendCommandToFigma("create_text", {
                      x: grandchild.style?.dimensions?.x || 0,
                      y: grandchild.style?.dimensions?.y || 0,
                      text: grandchild.content || "Text",
                      name: grandchild.name,
                      parentId: result.id,
                      fontColor: grandchild.style?.fill?.[0]?.color ? hexToRgba(grandchild.style.fill[0].color) : undefined
                    }) as { id: string; name: string };

                  } else if (grandchild.type === "frame") {
                    grandResult = await sendCommandToFigma("create_frame", {
                      x: grandchild.style?.dimensions?.x || 0,
                      y: grandchild.style?.dimensions?.y || 0,
                      width: grandchild.style?.dimensions?.width || 100,
                      height: grandchild.style?.dimensions?.height || 100,
                      name: grandchild.name,
                      parentId: result.id,
                      fillColor: grandchild.style?.fill?.[0]?.color ? hexToRgba(grandchild.style.fill[0].color) : undefined,
                      strokeColor: grandchild.style?.stroke?.color ? hexToRgba(grandchild.style.stroke.color) : undefined,
                      strokeWeight: grandchild.style?.stroke?.width
                    }) as { id: string; name: string };

                    // Set corner radius for grandchild if specified
                    if (grandchild.style?.cornerRadius) {
                      await sendCommandToFigma("set_corner_radius", {
                        nodeId: grandResult.id,
                        radius: grandchild.style.cornerRadius
                      });
                    }

                    // Set auto-layout for grandchild frame if specified
                    if (grandchild.layout?.enabled) {
                      await sendCommandToFigma("set_auto_layout", {
                        nodeId: grandResult.id,
                        layoutMode: grandchild.layout.direction === "horizontal" ? "HORIZONTAL" : "VERTICAL",
                        itemSpacing: grandchild.layout.spacing || 0,
                        paddingTop: grandchild.layout.padding?.top || grandchild.layout.padding?.vertical || grandchild.layout.padding?.all || 0,
                        paddingRight: grandchild.layout.padding?.right || grandchild.layout.padding?.horizontal || grandchild.layout.padding?.all || 0,
                        paddingBottom: grandchild.layout.padding?.bottom || grandchild.layout.padding?.vertical || grandchild.layout.padding?.all || 0,
                        paddingLeft: grandchild.layout.padding?.left || grandchild.layout.padding?.horizontal || grandchild.layout.padding?.all || 0
                      });
                    }
                  }

                  if (grandResult) {
                    createdNodes.push({ id: grandResult.id, name: grandResult.name, type: grandchild.type });
                    successCount++;
                    console.log(`        ✅ Created: ${grandResult.name}`);
                  }
                } catch (grandchildError) {
                  console.warn(`        ❌ Failed to create: ${grandchild.name}:`, grandchildError);
                }
              }
            }
          }
        } catch (childError) {
          console.warn(`  ❌ Failed to create: ${child.name}:`, childError);
        }
      }
    }

    const message = `🎉 Successfully created design "${design.meta.name}" with ${successCount} elements`;
    console.log(message);

    return {
      success: true,
      rootFrameId: rootFrame.id,
      createdNodes,
      message
    };

  } catch (error) {
    const message = `❌ Error creating design: ${error instanceof Error ? error.message : String(error)}`;
    console.error(message);
    return {
      success: false,
      rootFrameId: "",
      createdNodes: [],
      message
    };
  }
}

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
    const result = await processSchemaDesignCLI(design);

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