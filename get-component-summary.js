#!/usr/bin/env node

/**
 * Quick script to get component summary JSON
 */

import {
  connectToFigma,
  sendCommandToFigma,
  isConnected
} from './dist/talk_to_figma_mcp/server.js';

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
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

function normalizeComponent(component) {
  return {
    id: component.id,
    name: component.name || "Unnamed Component",
    type: component.type || "COMPONENT",
    key: component.key,
    description: component.description || "",
    tags: (typeof component.name === "string" ? component.name : component.name || "").split("/").map(tag => tag.trim()),
    hasProperties: !!component.componentProperties,
    propertyCount: component.componentProperties ? Object.keys(component.componentProperties).length : 0
  };
}

async function getComponentSummary() {
  try {
    console.log("🔗 Connecting to Figma WebSocket...");
    connectToFigma();
    await waitForConnection();
    console.log("✅ Connected to Figma socket server");

    console.log("📦 Fetching local components...");
    const raw = await sendCommandToFigma("get_local_components");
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

    console.log(`📊 Found ${components.length} components`);
    return JSON.stringify(summary, null, 2);

  } catch (error) {
    console.error("❌ Error getting component summary:", error);
    return JSON.stringify({ error: error.message }, null, 2);
  }
}

getComponentSummary().then(result => {
  console.log(result);
}).catch(error => {
  console.error("❌ Script failed:", error);
});