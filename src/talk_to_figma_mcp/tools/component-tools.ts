import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { sendCommandToFigma } from "../utils/websocket";

/**
 * Register component-related tools to the MCP server
 * This module contains tools for working with components in Figma
 * @param server - The MCP server instance
 */
export function registerComponentTools(server: McpServer): void {
  // Create Component Instance Tool
  server.tool(
    "create_component_instance",
    "Create an instance of a component in Figma",
    {
      componentKey: z.string().optional().describe("Key of the component to instantiate (for library components)"),
      nodeId: z.string().optional().describe("Node ID of the component to instantiate (for local components)"),
      x: z.number().describe("X position"),
      y: z.number().describe("Y position"),
      name: z.string().optional().describe("Optional name for the instance"),
      parentId: z.string().optional().describe("Optional parent node ID to append the instance to"),
      props: z.record(z.any()).optional().describe("Properties to set on the component instance"),
    },
    async ({ componentKey, nodeId, x, y, name, parentId, props }) => {
      try {
        const result = await sendCommandToFigma("create_component_instance", {
          componentKey,
          nodeId,
          x,
          y,
          name,
          parentId,
          props,
        });
        const typedResult = result as any;
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(typedResult),
            }
          ]
        }
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error creating component instance: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
        };
      }
    }
  );
}