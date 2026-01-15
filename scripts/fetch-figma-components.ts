#!/usr/bin/env bun

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  connectToFigma,
  joinChannel,
  sendCommandToFigma,
  isConnected,
} from "../src/talk_to_figma_mcp/utils/websocket.ts";
import { filterFigmaNode } from "../src/talk_to_figma_mcp/utils/figma-helpers.ts";
import type {
  ComponentEditableMetadata,
  ComponentInfo,
  ComponentNodeDefinition,
} from "../src/talk_to_figma_mcp/utils/rag-exporter.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");
const outputDir = path.join(rootDir, "test", "components");

const usage = `
Usage: bun run scripts/fetch-figma-components.ts <channel-id> [output-file]

Arguments:
  channel-id   Figma channel ID to connect to (required)
  output-file  Optional file name (saved inside test/components)
`;

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForConnection(timeoutMs = 10000) {
  const start = Date.now();
  while (!isConnected()) {
    if (Date.now() - start > timeoutMs) {
      throw new Error("Timed out waiting for Figma WebSocket connection");
    }
    await delay(200);
  }
}

function normalizeComponent(component: any): ComponentInfo {
  const details: ComponentInfo = {
    id: component.id,
    name: component.name || "Unnamed Component",
    type: component.type || "COMPONENT",
    key: component.key,
    description: component.description || "",
  };

  if (component.componentProperties) {
    details.properties = component.componentProperties;
  }

  if (component.defaultValues) {
    details.defaultProps = component.defaultValues;
  }

  if (component.type === "COMPONENT_SET" && component.variants) {
    details.variants = component.variants.map((variant: any) => {
      if (typeof variant === "string") {
        return variant;
      }
      return {
        id: variant.id,
        name: variant.name,
        properties: variant.properties,
      };
    });
  } else if (component.type === "COMPONENT_SET" && component.children) {
    details.variants = component.children.map((child: any) => child.name);
  }

  if (component.variantProperties) {
    details.variantProperties = component.variantProperties;
  }

  if (component.libraryName) {
    details.libraryName = component.libraryName;
  }

  if (typeof component.childrenCount === "number") {
    details.childrenCount = component.childrenCount;
  }

  const tagsSource =
    typeof component.name === "string" ? component.name : details.name;
  details.tags = tagsSource.split("/").map((tag: string) => tag.trim());

  return details;
}

function createEmptyEditableMetadata(): ComponentEditableMetadata {
  return {
    properties: [],
    textNodes: [],
    fillLayers: [],
  };
}

function extractEditableMetadata(
  structure: ComponentNodeDefinition | null
): ComponentEditableMetadata {
  const editable = createEmptyEditableMetadata();
  if (!structure) {
    return editable;
  }

  const walk = (node: ComponentNodeDefinition, path: number[], parentChildren?: ComponentNodeDefinition[], isRoot: boolean = false) => {
    // For root component, don't include it in the path
    const nextPath = isRoot ? [] : (parentChildren ? [...path, parentChildren.indexOf(node)] : path);

    if (node.componentProperties) {
      editable.properties.push({
        nodeId: node.id,
        name: node.name,
        path: nextPath,
        properties: node.componentProperties,
      });
    }

    if (typeof node.characters === "string" && node.characters.length > 0) {
      editable.textNodes.push({
        nodeId: node.id,
        name: node.name,
        path: nextPath,
        characters: node.characters,
      });
    }

    if (node.fills && node.fills.length > 0) {
      editable.fillLayers.push({
        nodeId: node.id,
        name: node.name,
        path: nextPath,
        fills: node.fills,
      });
    }

    if (node.children && node.children.length > 0) {
      node.children.forEach((child) => walk(child, nextPath, node.children, false));
    }
  };

  walk(structure, [], undefined, true);
  return editable;
}

async function fetchComponentDefinition(
  nodeId: string | undefined
): Promise<{
  structure: ComponentNodeDefinition | null;
  editable: ComponentEditableMetadata;
}> {
  if (!nodeId) {
    return { structure: null, editable: createEmptyEditableMetadata() };
  }

  try {
    const node = (await sendCommandToFigma("get_node_info", {
      nodeId,
    })) as any;
    const structure = filterFigmaNode(node) as ComponentNodeDefinition | null;
    return {
      structure,
      editable: extractEditableMetadata(structure ?? null),
    };
  } catch (error) {
    console.warn(
      `    ⚠️  Failed to fetch node definition for ${nodeId}: ${
        error instanceof Error ? error.message : String(error)
      }`
    );
    return {
      structure: null,
      editable: createEmptyEditableMetadata(),
    };
  }
}

async function enrichComponents(
  components: ComponentInfo[],
  label: string
): Promise<ComponentInfo[]> {
  if (components.length === 0) {
    return components;
  }

  console.log(
    `  ↪️  Building component definitions for ${label} (${components.length})`
  );

  const concurrency = 5;
  const enriched: ComponentInfo[] = [];
  for (let i = 0; i < components.length; i += concurrency) {
    const chunk = components.slice(i, i + concurrency);
    const chunkResults = await Promise.all(
      chunk.map(async (component) => {
        const { structure, editable } = await fetchComponentDefinition(
          component.id
        );
        return {
          ...component,
          structure,
          editable,
        };
      })
    );
    enriched.push(...chunkResults);
  }

  return enriched;
}

async function collectLocalComponents(): Promise<ComponentInfo[]> {
  try {
    const raw = (await sendCommandToFigma("get_local_components")) as any;
    const componentsArray = Array.isArray(raw?.components)
      ? raw.components
      : Array.isArray(raw)
        ? raw
        : [];
    return await enrichComponents(
      componentsArray.map(normalizeComponent),
      "local"
    );
  } catch (error) {
    console.warn(
      `⚠️  Failed to fetch local components: ${
        error instanceof Error ? error.message : String(error)
      }`
    );
    return [];
  }
}

async function main() {
  const [channelId, fileArg] = process.argv.slice(2);

  if (!channelId) {
    console.log(usage);
    process.exit(1);
  }

  console.log("🔗 Connecting to Figma WebSocket...");
  connectToFigma();
  await waitForConnection();
  console.log("✅ Connected to Figma socket server");

  console.log(`🔌 Joining channel: ${channelId}`);
  await joinChannel(channelId);
  console.log(`✅ Joined channel ${channelId}`);

  console.log("📦 Fetching components from Figma...");
  const localComponents = await collectLocalComponents();

  const payload = {
    channelId,
    exportDate: new Date().toISOString(),
    components: localComponents,
    count: localComponents.length,
  };

  fs.mkdirSync(outputDir, { recursive: true });
  const baseName =
    fileArg && fileArg.trim().length > 0
      ? fileArg.trim()
      : `figma-components-${Date.now()}.json`;
  const fileName = baseName.endsWith(".json")
    ? baseName
    : `${baseName}.json`;
  const outputPath = path.join(outputDir, fileName);

  fs.writeFileSync(outputPath, JSON.stringify(payload, null, 2), "utf-8");
  console.log(`💾 Saved component data to ${outputPath}`);
  console.log(`📊 Export summary: ${localComponents.length} local components`);
}

main().catch((error) => {
  console.error("❌ Failed to export components:", error);
  process.exit(1);
});
