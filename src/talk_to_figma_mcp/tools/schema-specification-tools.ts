import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import fs from "fs";
import path from "path";

/**
 * Register schema specification tools to the MCP server
 * This module provides tools for getting design schema specifications and examples
 * @param server - The MCP server instance
 */
export function registerSchemaSpecificationTools(server: McpServer): void {

  // Get Design Schema Specification Tool
  server.tool(
    "get_design_schema_spec",
    "Get the complete JSON schema specification for create_design_from_schema, including all supported types, properties, and structure",
    {
      format: z.enum(["complete", "summary", "typescript"]).optional().describe("Output format - 'complete' for full spec, 'summary' for overview, 'typescript' for TypeScript interface (default: complete)")
    },
    async ({ format = "complete" }) => {
      try {
        const schemaSpec = {
          title: "Figma Design Schema Specification",
          description: "Complete JSON schema for creating design layouts in Figma using create_design_from_schema",
          version: "2.0",
          structure: {
            meta: {
              required: ["name", "artboardSize"],
              properties: {
                name: { type: "string", description: "Design name" },
                version: { type: "string", optional: true, description: "Design version" },
                description: { type: "string", optional: true, description: "Design description" },
                artboardSize: {
                  type: "object",
                  required: ["width", "height"],
                  properties: {
                    width: { type: "number", description: "Artboard width in pixels" },
                    height: { type: "number", description: "Artboard height in pixels" }
                  }
                },
                designSystem: {
                  type: "object",
                  optional: true,
                  properties: {
                    colors: {
                      type: "object",
                      description: "Color palette with HEX values",
                      pattern: "Record<string, #RRGGBB>"
                    },
                    typography: {
                      type: "object",
                      description: "Typography definitions"
                    },
                    spacing: {
                      type: "object",
                      description: "Spacing scale",
                      pattern: "Record<string, number>"
                    }
                  }
                }
              }
            },
            rootFrame: {
              type: "object",
              required: ["type", "name"],
              properties: {
                type: { enum: ["frame", "component"], description: "Root frame type" },
                name: { type: "string", description: "Root frame name" },
                layout: {
                  type: "object",
                  optional: true,
                  properties: {
                    enabled: { type: "boolean", default: true, description: "Enable auto layout" },
                    direction: { enum: ["horizontal", "vertical"], description: "Layout direction" },
                    spacing: { type: "number", default: 0, description: "Space between items" },
                    wrap: { type: "boolean", optional: true, description: "Enable wrapping" },
                    padding: {
                      type: "object",
                      optional: true,
                      properties: {
                        top: { type: "number", optional: true },
                        right: { type: "number", optional: true },
                        bottom: { type: "number", optional: true },
                        left: { type: "number", optional: true },
                        horizontal: { type: "number", optional: true, description: "Sets left and right" },
                        vertical: { type: "number", optional: true, description: "Sets top and bottom" },
                        all: { type: "number", optional: true, description: "Sets all sides" }
                      }
                    }
                  }
                },
                style: {
                  type: "object",
                  optional: true,
                  properties: {
                    fill: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          type: { literal: "solid" },
                          color: { type: "string", pattern: "#RRGGBB" }
                        }
                      }
                    },
                    stroke: {
                      type: "object",
                      optional: true,
                      properties: {
                        color: { type: "string", pattern: "#RRGGBB" },
                        width: { type: "number", optional: true }
                      }
                    },
                    cornerRadius: { type: "number", optional: true },
                    dimensions: {
                      type: "object",
                      optional: true,
                      properties: {
                        width: { type: "number", optional: true },
                        height: { type: "number", optional: true },
                        x: { type: "number", optional: true },
                        y: { type: "number", optional: true }
                      }
                    }
                  }
                },
                children: {
                  type: "array",
                  optional: true,
                  description: "Child elements - supports unlimited nesting",
                  items: "NodeTypes"
                }
              }
            }
          },
          nodeTypes: {
            frame: {
              type: "frame",
              properties: {
                name: { type: "string", required: true },
                layout: { ref: "AutoLayout", optional: true },
                style: { ref: "NodeStyle", optional: true },
                children: { type: "array", items: "NodeTypes", optional: true }
              }
            },
            text: {
              type: "text",
              properties: {
                name: { type: "string", required: true },
                content: { type: "string", required: true, description: "Text content to display" },
                style: {
                  extends: "NodeStyle",
                  additional: {
                    fontSize: { type: "number", optional: true },
                    fontWeight: { type: "number", optional: true },
                    fontFamily: { type: "string", optional: true },
                    lineHeight: { type: "number", optional: true }
                  }
                }
              }
            },
            rectangle: {
              type: "rectangle",
              properties: {
                name: { type: "string", required: true },
                style: { ref: "NodeStyle", optional: true }
              }
            },
            "component-instance": {
              type: "component-instance",
              properties: {
                name: { type: "string", required: true },
                nodeId: { type: "string", optional: true, description: "Node ID for local components" },
                componentKey: { type: "string", optional: true, description: "Component key for library components" },
                props: {
                  type: "object",
                  optional: true,
                  description: "Legacy property system - use overrides instead",
                  pattern: "Record<string, any>"
                },
                overrides: {
                  type: "object",
                  optional: true,
                  description: "Component overrides applied after instantiation",
                  properties: {
                    properties: {
                      type: "object",
                      optional: true,
                      description: "Component property overrides",
                      pattern: "Record<string, string | number | boolean>"
                    },
                    texts: {
                      type: "array",
                      optional: true,
                      description: "Text content overrides using node paths",
                      items: {
                        type: "object",
                        properties: {
                          path: {
                            type: "array",
                            items: "number",
                            description: "Node path using numeric indices (e.g., [1, 0, 2] for nested element access)"
                          },
                          value: { type: "string", description: "Replacement text content" }
                        }
                      }
                    }
                  }
                },
                style: { ref: "NodeStyle", optional: true }
              }
            }
          },
          examples: {
            basic: "Simple page with text and rectangle",
            component_usage: "Page using component instances with overrides",
            complex_layout: "Multi-level nested layout with auto-layout"
          }
        };

        if (format === "summary") {
          const summary = {
            title: schemaSpec.title,
            version: schemaSpec.version,
            description: schemaSpec.description,
            structure_overview: {
              meta: "Design metadata (name, size, colors, etc.)",
              rootFrame: "Main container with optional auto-layout",
              children: "Nested elements - unlimited depth supported"
            },
            supported_node_types: ["frame", "text", "rectangle", "component-instance"],
            key_features: [
              "Auto-layout with flex properties",
              "Component instances with overrides",
              "Unlimited nesting depth",
              "Text and property overrides",
              "Design system integration",
              "Fill, stroke, corner radius styling"
            ]
          };

          return {
            content: [
              {
                type: "text",
                text: `📋 Design Schema Summary\n\n${JSON.stringify(summary, null, 2)}`
              }
            ]
          };
        }

        if (format === "typescript") {
          const tsInterface = `
// Design Schema TypeScript Interfaces

interface DesignMeta {
  name: string;
  version?: string;
  description?: string;
  artboardSize: {
    width: number;
    height: number;
  };
  designSystem?: {
    colors?: Record<string, string>; // HEX colors
    typography?: Record<string, any>;
    spacing?: Record<string, number>;
  };
}

interface AutoLayout {
  enabled?: boolean;
  direction: "horizontal" | "vertical";
  spacing?: number;
  wrap?: boolean;
  padding?: {
    top?: number;
    right?: number;
    bottom?: number;
    left?: number;
    horizontal?: number;
    vertical?: number;
    all?: number;
  };
}

interface NodeStyle {
  fill?: Array<{ type: "solid"; color: string }>;
  stroke?: { color: string; width?: number };
  cornerRadius?: number;
  dimensions?: {
    width?: number;
    height?: number;
    x?: number;
    y?: number;
  };
}

interface ComponentOverrides {
  properties?: Record<string, string | number | boolean>;
  texts?: Array<{
    path: number[]; // Node path using numeric indices
    value: string;
  }>;
}

interface FrameNode {
  type: "frame";
  name: string;
  layout?: AutoLayout;
  style?: NodeStyle;
  children?: DesignNode[];
}

interface TextNode {
  type: "text";
  name: string;
  content: string;
  style?: NodeStyle & {
    fontSize?: number;
    fontWeight?: number;
    fontFamily?: string;
    lineHeight?: number;
  };
}

interface RectangleNode {
  type: "rectangle";
  name: string;
  style?: NodeStyle;
}

interface ComponentInstanceNode {
  type: "component-instance";
  name: string;
  nodeId?: string; // For local components
  componentKey?: string; // For library components
  props?: Record<string, any>; // Legacy - use overrides
  overrides?: ComponentOverrides;
  style?: NodeStyle;
}

type DesignNode = FrameNode | TextNode | RectangleNode | ComponentInstanceNode;

interface DesignSchema {
  meta: DesignMeta;
  rootFrame: FrameNode;
}
          `.trim();

          return {
            content: [
              {
                type: "text",
                text: `🔧 TypeScript Interfaces\n\n\`\`\`typescript\n${tsInterface}\n\`\`\``
              }
            ]
          };
        }

        return {
          content: [
            {
              type: "text",
              text: `📐 Complete Design Schema Specification\n\n${JSON.stringify(schemaSpec, null, 2)}`
            }
          ]
        };

      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error getting design schema specification: ${error instanceof Error ? error.message : String(error)}`
            }
          ]
        };
      }
    }
  );

  // Get Design Schema Examples Tool
  server.tool(
    "get_design_schema_examples",
    "Get example JSON schemas showing different design patterns and component usage",
    {
      example: z.enum(["basic", "component_usage", "complex_layout", "all"]).optional().describe("Specific example to get, or 'all' for all examples (default: all)"),
      withComponents: z.boolean().optional().describe("Whether to include component metadata in examples (default: false)")
    },
    async ({ example = "all", withComponents = false }) => {
      try {
        const examples = {
          basic: {
            title: "Basic Layout Example",
            description: "Simple page with text and rectangles",
            schema: {
              meta: {
                name: "Basic Example",
                version: "1.0",
                artboardSize: { width: 800, height: 600 },
                designSystem: {
                  colors: {
                    primary: "#007AFF",
                    background: "#FFFFFF",
                    text: "#000000"
                  }
                }
              },
              rootFrame: {
                type: "frame",
                name: "BasicPage",
                layout: {
                  enabled: true,
                  direction: "vertical",
                  spacing: 16,
                  padding: { all: 20 }
                },
                style: {
                  fill: [{ type: "solid", color: "#FFFFFF" }]
                },
                children: [
                  {
                    type: "text",
                    name: "Title",
                    content: "Welcome to Basic Layout",
                    style: {
                      dimensions: { width: 760, height: 40 },
                      fill: [{ type: "solid", color: "#000000" }]
                    }
                  },
                  {
                    type: "rectangle",
                    name: "ContentArea",
                    style: {
                      dimensions: { width: 760, height: 200 },
                      fill: [{ type: "solid", color: "#F0F0F0" }],
                      cornerRadius: 8
                    }
                  }
                ]
              }
            }
          },

          component_usage: {
            title: "Component Usage Example",
            description: "Page using component instances with text and property overrides",
            schema: {
              meta: {
                name: "Component Example",
                version: "1.0",
                artboardSize: { width: 1200, height: 800 },
                designSystem: {
                  colors: {
                    primary: "#0066CC",
                    background: "#F8F9FA"
                  }
                }
              },
              rootFrame: {
                type: "frame",
                name: "ComponentPage",
                layout: {
                  enabled: true,
                  direction: "vertical",
                  spacing: 24,
                  padding: { all: 32 }
                },
                children: [
                  {
                    type: "component-instance",
                    name: "PageHeader",
                    nodeId: "32:2044",
                    style: {
                      dimensions: { width: 1136, height: 80 }
                    },
                    overrides: {
                      texts: [
                        {
                          path: [1, 0, 0],
                          value: "Component Demo Page"
                        },
                        {
                          path: [1, 0, 1],
                          value: "Showcasing component overrides"
                        }
                      ]
                    }
                  },
                  {
                    type: "frame",
                    name: "CardGrid",
                    layout: {
                      enabled: true,
                      direction: "horizontal",
                      spacing: 16,
                      wrap: true
                    },
                    children: [
                      {
                        type: "component-instance",
                        name: "Card1",
                        nodeId: "11:1712",
                        style: {
                          dimensions: { width: 280, height: 200 }
                        },
                        overrides: {
                          properties: { variant: "primary", state: "active" },
                          texts: [
                            { path: [1, 0, 0], value: "First Card" },
                            { path: [1, 1, 0], value: "This is the first card" }
                          ]
                        }
                      },
                      {
                        type: "component-instance",
                        name: "Card2",
                        nodeId: "11:1712",
                        style: {
                          dimensions: { width: 280, height: 200 }
                        },
                        overrides: {
                          properties: { variant: "secondary", state: "default" },
                          texts: [
                            { path: [1, 0, 0], value: "Second Card" },
                            { path: [1, 1, 0], value: "This is the second card" }
                          ]
                        }
                      }
                    ]
                  }
                ]
              }
            }
          },

          complex_layout: {
            title: "Complex Multi-Level Layout",
            description: "Advanced layout with nested frames and mixed content types",
            schema: {
              meta: {
                name: "Complex Layout",
                version: "2.0",
                artboardSize: { width: 1440, height: 1024 },
                designSystem: {
                  colors: {
                    primary: "#0F62FE",
                    surface: "#FFFFFF",
                    background: "#F4F4F4"
                  },
                  spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 }
                }
              },
              rootFrame: {
                type: "frame",
                name: "ComplexApp",
                layout: {
                  enabled: true,
                  direction: "horizontal",
                  spacing: 0
                },
                children: [
                  {
                    type: "component-instance",
                    name: "Sidebar",
                    nodeId: "122:666",
                    style: {
                      dimensions: { width: 240, height: 1024 }
                    }
                  },
                  {
                    type: "frame",
                    name: "MainContent",
                    layout: {
                      enabled: true,
                      direction: "vertical",
                      spacing: 24,
                      padding: { all: 32 }
                    },
                    style: {
                      dimensions: { width: 1200 },
                      fill: [{ type: "solid", color: "#FFFFFF" }]
                    },
                    children: [
                      {
                        type: "frame",
                        name: "Header",
                        layout: {
                          enabled: true,
                          direction: "horizontal",
                          spacing: 16
                        },
                        children: [
                          {
                            type: "text",
                            name: "PageTitle",
                            content: "Dashboard",
                            style: {
                              dimensions: { width: 200, height: 32 },
                              fill: [{ type: "solid", color: "#000000" }]
                            }
                          },
                          {
                            type: "component-instance",
                            name: "SearchBar",
                            nodeId: "37:7632",
                            style: {
                              dimensions: { width: 400, height: 40 }
                            }
                          }
                        ]
                      },
                      {
                        type: "frame",
                        name: "ContentGrid",
                        layout: {
                          enabled: true,
                          direction: "horizontal",
                          spacing: 16,
                          wrap: true
                        },
                        children: [
                          {
                            type: "frame",
                            name: "MetricsSection",
                            layout: {
                              enabled: true,
                              direction: "vertical",
                              spacing: 12
                            },
                            style: {
                              dimensions: { width: 400 }
                            },
                            children: [
                              {
                                type: "text",
                                name: "MetricsTitle",
                                content: "Key Metrics",
                                style: {
                                  fill: [{ type: "solid", color: "#000000" }]
                                }
                              },
                              {
                                type: "component-instance",
                                name: "MetricCard1",
                                nodeId: "11:1712",
                                style: {
                                  dimensions: { width: 400, height: 100 }
                                },
                                overrides: {
                                  texts: [
                                    { path: [1, 0], value: "1,234" },
                                    { path: [1, 1], value: "Total Users" }
                                  ]
                                }
                              }
                            ]
                          }
                        ]
                      }
                    ]
                  }
                ]
              }
            }
          }
        };

        if (example !== "all" && examples[example as keyof typeof examples]) {
          const selectedExample = examples[example as keyof typeof examples];

          let result = `📄 ${selectedExample.title}\n\n${selectedExample.description}\n\n${JSON.stringify(selectedExample.schema, null, 2)}`;

          if (withComponents) {
            result += "\n\n📦 Component Usage Notes:\n";
            result += "- Use export_figma_components to get available component nodeIds\n";
            result += "- Component overrides.texts paths reference component structure\n";
            result += "- Component overrides.properties set component variant properties";
          }

          return {
            content: [
              {
                type: "text",
                text: result
              }
            ]
          };
        }

        let allExamples = "📚 Design Schema Examples\n\n";

        for (const [key, exampleData] of Object.entries(examples)) {
          allExamples += `## ${exampleData.title}\n`;
          allExamples += `${exampleData.description}\n\n`;
          allExamples += `\`\`\`json\n${JSON.stringify(exampleData.schema, null, 2)}\n\`\`\`\n\n`;
        }

        if (withComponents) {
          allExamples += "\n\n📦 Working with Components:\n";
          allExamples += "1. Use `export_figma_components` to get available component nodeIds and their structure\n";
          allExamples += "2. Use `get_component_details(nodeId)` to see component's editable properties and text nodes\n";
          allExamples += "3. Reference text nodes by their path in the component structure for overrides\n";
          allExamples += "4. Set component properties using overrides.properties with the exact property names";
        }

        return {
          content: [
            {
              type: "text",
              text: allExamples
            }
          ]
        };

      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error getting design schema examples: ${error instanceof Error ? error.message : String(error)}`
            }
          ]
        };
      }
    }
  );

  // Get Current Schema Sample Tool
  server.tool(
    "get_current_schema_samples",
    "Get real schema samples from the test/mocks directory to see actual working examples",
    {
      sample: z.enum(["cost-automation", "my-agent-top", "all"]).optional().describe("Specific sample to get (default: all)")
    },
    async ({ sample = "all" }) => {
      try {
        const mockFiles = {
          "cost-automation": "/Users/odkey/work/bassdrum/pj_tangity_ai_design/develop/claude-talk-to-figma-mcp/test/mocks/cost-automation-agents.json",
          "my-agent-top": "/Users/odkey/work/bassdrum/pj_tangity_ai_design/develop/claude-talk-to-figma-mcp/test/mocks/my_agent_top_schema.json"
        };

        if (sample !== "all" && mockFiles[sample as keyof typeof mockFiles]) {
          const filePath = mockFiles[sample as keyof typeof mockFiles];
          try {
            const content = fs.readFileSync(filePath, 'utf8');
            const parsed = JSON.parse(content);

            return {
              content: [
                {
                  type: "text",
                  text: `📄 Real Schema Sample: ${sample}\n\nFile: ${path.basename(filePath)}\n\n${JSON.stringify(parsed, null, 2)}`
                }
              ]
            };
          } catch (fileError) {
            return {
              content: [
                {
                  type: "text",
                  text: `Error reading sample file ${filePath}: ${fileError instanceof Error ? fileError.message : String(fileError)}`
                }
              ]
            };
          }
        }

        let allSamples = "📚 Real Schema Samples from Project\n\n";

        for (const [key, filePath] of Object.entries(mockFiles)) {
          try {
            const content = fs.readFileSync(filePath, 'utf8');
            const parsed = JSON.parse(content);

            allSamples += `## ${key.replace('-', ' ').replace(/\b\w/g, l => l.toUpperCase())}\n`;
            allSamples += `File: ${path.basename(filePath)}\n`;
            allSamples += `Components used: ${countComponents(parsed)}\n`;
            allSamples += `Layout complexity: ${getLayoutComplexity(parsed)}\n\n`;
            allSamples += `\`\`\`json\n${JSON.stringify(parsed, null, 2)}\n\`\`\`\n\n`;
          } catch (fileError) {
            allSamples += `## ${key} (Error)\nCould not read ${path.basename(filePath)}: ${fileError instanceof Error ? fileError.message : String(fileError)}\n\n`;
          }
        }

        return {
          content: [
            {
              type: "text",
              text: allSamples
            }
          ]
        };

      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error getting current schema samples: ${error instanceof Error ? error.message : String(error)}`
            }
          ]
        };
      }
    }
  );

  // Helper functions
  function countComponents(schema: any): string {
    let count = 0;

    function countInNode(node: any) {
      if (node.type === "component-instance") {
        count++;
      }
      if (node.children) {
        node.children.forEach(countInNode);
      }
    }

    if (schema.rootFrame) {
      countInNode(schema.rootFrame);
    }

    return `${count} component instances`;
  }

  function getLayoutComplexity(schema: any): string {
    let maxDepth = 0;
    let autoLayoutCount = 0;

    function analyzeNode(node: any, depth: number = 0) {
      maxDepth = Math.max(maxDepth, depth);
      if (node.layout?.enabled) {
        autoLayoutCount++;
      }
      if (node.children) {
        node.children.forEach((child: any) => analyzeNode(child, depth + 1));
      }
    }

    if (schema.rootFrame) {
      analyzeNode(schema.rootFrame);
    }

    return `${maxDepth} levels deep, ${autoLayoutCount} auto-layouts`;
  }
}