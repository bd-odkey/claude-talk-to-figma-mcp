import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { sendCommandToFigma } from "../utils/websocket.js";
import { filterFigmaNode, filterFigmaNodeLightweight } from "../utils/figma-helpers.js";
import type {
  ComponentEditableMetadata,
  ComponentInfo,
  ComponentNodeDefinition,
} from "../utils/rag-exporter.js";

/**
 * Register component export tools to the MCP server
 * This module provides tools for fetching and exporting Figma component data
 * @param server - The MCP server instance
 */
export function registerComponentExportTools(server: McpServer): void {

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
      const structure = filterFigmaNodeLightweight(node) as ComponentNodeDefinition | null;
      return {
        structure,
        editable: extractEditableMetadata(structure ?? null),
      };
    } catch (error) {
      return {
        structure: null,
        editable: createEmptyEditableMetadata(),
      };
    }
  }

  async function enrichComponents(
    components: ComponentInfo[]
  ): Promise<ComponentInfo[]> {
    if (components.length === 0) {
      return components;
    }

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

  // Export Local Components Tool
  server.tool(
    "export_figma_components",
    "Export all local Figma components with detailed metadata including properties, text nodes, and structure",
    {
      includeDefinitions: z.boolean().optional().describe("Whether to include component structure and editable metadata (default: true)"),
      format: z.enum(["json", "summary"]).optional().describe("Output format - 'json' for complete data, 'summary' for basic info only (default: json)")
    },
    async ({ includeDefinitions = true, format = "json" }) => {
      try {
        // Fetch local components
        const raw = (await sendCommandToFigma("get_local_components")) as any;
        const componentsArray = Array.isArray(raw?.components)
          ? raw.components
          : Array.isArray(raw)
            ? raw
            : [];

        let components = componentsArray.map(normalizeComponent);

        // Enrich with definitions if requested
        if (includeDefinitions && format === "json") {
          components = await enrichComponents(components);
        }

        const payload = {
          exportDate: new Date().toISOString(),
          components,
          count: components.length,
        };

        if (format === "summary") {
          const summary = {
            exportDate: payload.exportDate,
            count: payload.count,
            components: components.map((c: ComponentInfo) => ({
              id: c.id,
              name: c.name,
              type: c.type,
              key: c.key,
              description: c.description,
              tags: c.tags
            }))
          };

          return {
            content: [
              {
                type: "text",
                text: `📦 Figma Components Summary (${summary.count} components)\n\n${JSON.stringify(summary, null, 2)}`
              }
            ]
          };
        }

        return {
          content: [
            {
              type: "text",
              text: `📦 Figma Components Export (${payload.count} components)\n\n${JSON.stringify(payload, null, 2)}`
            }
          ]
        };

      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error exporting Figma components: ${error instanceof Error ? error.message : String(error)}`
            }
          ]
        };
      }
    }
  );

  // Get Component Details Tool
  server.tool(
    "get_component_details",
    "Get detailed information about a specific Figma component including structure and editable metadata",
    {
      nodeId: z.string().describe("The node ID of the component to analyze")
    },
    async ({ nodeId }) => {
      try {
        // First get basic component info
        const componentInfo = await sendCommandToFigma("get_node_info", { nodeId }) as any;
        const normalizedComponent = normalizeComponent(componentInfo);

        // Get detailed structure and editable metadata
        const { structure, editable } = await fetchComponentDefinition(nodeId);

        const result = {
          ...normalizedComponent,
          structure,
          editable
        };

        return {
          content: [
            {
              type: "text",
              text: `🔍 Component Details: ${normalizedComponent.name}\n\n${JSON.stringify(result)}`
            }
          ]
        };

      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error fetching component details: ${error instanceof Error ? error.message : String(error)}`
            }
          ]
        };
      }
    }
  );

  // List Components Tool
  server.tool(
    "list_figma_components",
    "List all local Figma components with basic information",
    {
      filter: z.string().optional().describe("Optional filter text to match component names"),
      limit: z.number().optional().describe("Maximum number of components to return (default: unlimited)")
    },
    async ({ filter, limit }) => {
      try {
        const raw = (await sendCommandToFigma("get_local_components")) as any;
        const componentsArray = Array.isArray(raw?.components)
          ? raw.components
          : Array.isArray(raw)
            ? raw
            : [];

        let components = componentsArray.map(normalizeComponent);

        // Apply filter if provided
        if (filter) {
          const filterLower = filter.toLowerCase();
          components = components.filter((c: ComponentInfo) =>
            c.name.toLowerCase().includes(filterLower) ||
            (c.description || '').toLowerCase().includes(filterLower) ||
            (c.tags || []).some((tag: string) => tag.toLowerCase().includes(filterLower))
          );
        }

        // Apply limit if provided
        if (limit) {
          components = components.slice(0, limit);
        }

        const componentList = components.map((c: ComponentInfo) =>
          `• ${c.name} (${c.type}) - ID: ${c.id}\n  ${c.description || 'No description'}\n  Tags: ${(c.tags || []).join(', ')}`
        ).join('\n\n');

        return {
          content: [
            {
              type: "text",
              text: `📋 Figma Components List (${components.length} components)\n\n${componentList}`
            }
          ]
        };

      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error listing Figma components: ${error instanceof Error ? error.message : String(error)}`
            }
          ]
        };
      }
    }
  );

  // Get Component Design Metadata Tool (Lightweight for Claude)
  server.tool(
    "get_component_design_metadata",
    "Get lightweight design metadata for components - only essential info needed for creating page designs like cost-automation-agents.json",
    {
      componentIds: z.array(z.string()).optional().describe("Specific component IDs to analyze (if not provided, gets all)"),
      maxComponents: z.number().optional().describe("Maximum number of components to process (default: 20)"),
      includeTextPaths: z.boolean().optional().describe("Include text node paths for overrides (default: true)")
    },
    async ({ componentIds, maxComponents = 20, includeTextPaths = true }) => {
      try {
        // Get components list
        const raw = (await sendCommandToFigma("get_local_components")) as any;
        const componentsArray = Array.isArray(raw?.components)
          ? raw.components
          : Array.isArray(raw)
            ? raw
            : [];

        let components = componentsArray.map(normalizeComponent);

        // Filter by specific IDs if provided
        if (componentIds && componentIds.length > 0) {
          components = components.filter((c: ComponentInfo) => componentIds.includes(c.id));
        }

        // Limit components to process
        components = components.slice(0, maxComponents);

        const designMetadata: any[] = [];

        // Process each component to extract design-relevant metadata
        for (const component of components) {
          const componentMetadata: any = {
            id: component.id,
            name: component.name,
            type: component.type,
            key: component.key,
            description: component.description || "",
            tags: component.tags || []
          };

          // Add component properties if available
          if (component.properties) {
            componentMetadata.properties = Object.keys(component.properties).map(key => ({
              name: key,
              type: component.properties[key]?.type || "VARIANT",
              options: component.properties[key]?.variantOptions || []
            }));
          }

          // Get editable structure if requested
          if (includeTextPaths) {
            try {
              const { editable } = await fetchComponentDefinition(component.id);

              // Only include essential editable metadata
              componentMetadata.editable = {
                hasProperties: editable.properties.length > 0,
                textNodes: editable.textNodes.map(node => ({
                  name: node.name,
                  path: node.path,
                  defaultText: node.characters || ""
                })).slice(0, 10), // Limit to 10 text nodes
                fillLayers: editable.fillLayers.length,
                summary: `${editable.textNodes.length} text nodes, ${editable.fillLayers.length} fill layers, ${editable.properties.length} property nodes`
              };
            } catch (error) {
              componentMetadata.editable = {
                hasProperties: false,
                textNodes: [],
                fillLayers: 0,
                summary: "Could not analyze structure"
              };
            }
          }

          designMetadata.push(componentMetadata);
        }

        const result = {
          exportDate: new Date().toISOString(),
          count: designMetadata.length,
          purpose: "Lightweight component metadata for creating page designs",
          usage: "Use nodeId for component-instance type, use editable.textNodes paths for overrides.texts",
          components: designMetadata
        };

        return {
          content: [
            {
              type: "text",
              text: `🎯 Component Design Metadata (${result.count} components)\n\nOptimized for page design creation.\n\n${JSON.stringify(result, null, 2)}`
            }
          ]
        };

      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error getting component design metadata: ${error instanceof Error ? error.message : String(error)}`
            }
          ]
        };
      }
    }
  );

  // Get Page Design Template Tool
  server.tool(
    "get_page_design_template",
    "Generate a complete page design template with component placeholders - ready to customize for specific pages",
    {
      pageName: z.string().describe("Name of the page to create"),
      pageType: z.enum(["dashboard", "form", "list", "detail", "custom"]).describe("Type of page layout"),
      componentFilter: z.string().optional().describe("Filter components by name (e.g., 'Card', 'Button')"),
      artboardSize: z.object({
        width: z.number().optional().describe("Artboard width (default: 1440)"),
        height: z.number().optional().describe("Artboard height (default: 1024)")
      }).optional()
    },
    async ({ pageName, pageType, componentFilter, artboardSize }) => {
      try {
        // Get available components
        const raw = (await sendCommandToFigma("get_local_components")) as any;
        const componentsArray = Array.isArray(raw?.components)
          ? raw.components
          : Array.isArray(raw)
            ? raw
            : [];

        let components = componentsArray.map(normalizeComponent);

        // Filter components if specified
        if (componentFilter) {
          const filterLower = componentFilter.toLowerCase();
          components = components.filter((c: ComponentInfo) =>
            c.name.toLowerCase().includes(filterLower)
          );
        }

        // Get some key components for the template
        const menuComponent = components.find((c: ComponentInfo) => c.name.toLowerCase().includes('menu') || c.name.toLowerCase().includes('sidebar'));
        const headerComponent = components.find((c: ComponentInfo) => c.name.toLowerCase().includes('header') || c.name.toLowerCase().includes('page'));
        const cardComponents = components.filter((c: ComponentInfo) => c.name.toLowerCase().includes('card') || c.name.toLowerCase().includes('panel')).slice(0, 3);
        const buttonComponents = components.filter((c: ComponentInfo) => c.name.toLowerCase().includes('button') || c.name.toLowerCase().includes('cta')).slice(0, 2);

        const template = {
          meta: {
            name: pageName,
            version: "1.0",
            description: `${pageType} page generated from template`,
            artboardSize: {
              width: artboardSize?.width || 1440,
              height: artboardSize?.height || 1024
            },
            designSystem: {
              colors: {
                primary: "#0066CC",
                surface: "#FFFFFF",
                background: "#F8F9FA",
                text: "#111322",
                textSecondary: "#4B5563"
              },
              spacing: {
                xs: 4,
                sm: 8,
                md: 16,
                lg: 24,
                xl: 32
              }
            }
          },
          rootFrame: {
            type: "frame",
            name: pageName,
            layout: {
              enabled: true,
              direction: "horizontal",
              spacing: 0
            },
            style: {
              fill: [{ type: "solid", color: "#F8F9FA" }],
              dimensions: {
                width: artboardSize?.width || 1440,
                height: artboardSize?.height || 1024,
                x: 0,
                y: 0
              }
            },
            children: [] as any[]
          },
          availableComponents: {
            menu: menuComponent ? { id: menuComponent.id, name: menuComponent.name } : null,
            header: headerComponent ? { id: headerComponent.id, name: headerComponent.name } : null,
            cards: cardComponents.map((c: ComponentInfo) => ({ id: c.id, name: c.name })),
            buttons: buttonComponents.map((c: ComponentInfo) => ({ id: c.id, name: c.name })),
            total: components.length
          }
        };

        // Add layout based on page type
        if (menuComponent) {
          template.rootFrame.children.push({
            type: "component-instance",
            name: "SidebarMenu",
            nodeId: menuComponent.id,
            style: {
              dimensions: {
                width: 240,
                height: artboardSize?.height || 1024
              }
            },
            overrides: {
              texts: [
                { path: ["REPLACE_WITH_ACTUAL_PATH"], value: "Navigation" }
              ]
            }
          });
        }

        // Add main content area
        const mainContentChildren: any[] = [];

        if (headerComponent) {
          mainContentChildren.push({
            type: "component-instance",
            name: "PageHeader",
            nodeId: headerComponent.id,
            style: {
              dimensions: {
                width: menuComponent ? 1200 : 1440,
                height: 100
              }
            },
            overrides: {
              texts: [
                { path: ["REPLACE_WITH_ACTUAL_PATH"], value: pageName }
              ]
            }
          });
        }

        // Add content based on page type
        if (pageType === "dashboard" && cardComponents.length > 0) {
          mainContentChildren.push({
            type: "frame",
            name: "DashboardGrid",
            layout: {
              enabled: true,
              direction: "horizontal",
              spacing: 16,
              wrap: true,
              padding: { all: 24 }
            },
            children: cardComponents.slice(0, 6).map((card: ComponentInfo, index: number) => ({
              type: "component-instance",
              name: `DashboardCard_${index + 1}`,
              nodeId: card.id,
              style: {
                dimensions: {
                  width: 280,
                  height: 200
                }
              },
              overrides: {
                texts: [
                  { path: ["REPLACE_WITH_ACTUAL_PATH"], value: `Card ${index + 1}` }
                ]
              }
            }))
          });
        }

        template.rootFrame.children.push({
          type: "frame",
          name: "MainContent",
          layout: {
            enabled: true,
            direction: "vertical",
            spacing: 24,
            padding: { all: 32 }
          },
          style: {
            dimensions: {
              width: menuComponent ? 1200 : 1440
            },
            fill: [{ type: "solid", color: "#FFFFFF" }]
          },
          children: mainContentChildren
        });

        const instructions = `
📝 Template Usage Instructions:

1. Replace "REPLACE_WITH_ACTUAL_PATH" with actual component text node paths
2. Get actual paths using: get_component_details(nodeId: "component_id")
3. Customize text content in overrides.texts
4. Add more components from availableComponents list
5. Modify colors in designSystem.colors
6. Adjust layout spacing and padding as needed

Example path replacement:
Instead of: { path: ["REPLACE_WITH_ACTUAL_PATH"], value: "Title" }
Use: { path: [1, 0, 0], value: "Title" }
        `;

        return {
          content: [
            {
              type: "text",
              text: `🏗️ Page Design Template: ${pageName}\n\n${JSON.stringify(template, null, 2)}\n\n${instructions}`
            }
          ]
        };

      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error creating page design template: ${error instanceof Error ? error.message : String(error)}`
            }
          ]
        };
      }
    }
  );
}