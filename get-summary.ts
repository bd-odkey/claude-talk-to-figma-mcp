#!/usr/bin/env bun

import {
  connectToFigma,
  sendCommandToFigma,
  isConnected,
} from "../src/talk_to_figma_mcp/utils/websocket.ts";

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

function normalizeComponent(component: any) {
  return {
    id: component.id,
    name: component.name || "Unnamed Component",
    type: component.type || "COMPONENT",
    key: component.key,
    description: component.description || "",
    tags: (typeof component.name === "string" ? component.name : component.name || "").split("/").map((tag: string) => tag.trim()),
    hasProperties: !!component.componentProperties,
    propertyCount: component.componentProperties ? Object.keys(component.componentProperties).length : 0
  };
}

async function main() {
  try {
    console.log("🔗 Connecting to Figma WebSocket...");
    connectToFigma();
    await waitForConnection();
    console.log("✅ Connected to Figma socket server");

    console.log("📦 Fetching local components...");
    const raw = await sendCommandToFigma("get_local_components") as any;
    const componentsArray = Array.isArray(raw?.components)
      ? raw.components
      : Array.isArray(raw)
        ? raw
        : [];

    const components = componentsArray.map(normalizeComponent);

    const summary = {
      exportDate: new Date().toISOString(),
      count: components.length,
      purpose: "Component summary for quick overview",
      components: components
    };

    console.log(`📊 Component Summary (${components.length} total)`);
    console.log(JSON.stringify(summary, null, 2));

  } catch (error) {
    console.error("❌ Error getting component summary:", error);
  }
}

main();