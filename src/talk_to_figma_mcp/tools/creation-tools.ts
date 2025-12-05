import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { sendCommandToFigma } from "../utils/websocket.js";
import { validateSchemaDesign } from "../utils/schema-processor.js";

/**
 * Register creation tools to the MCP server
 * This module contains tools for creating various shapes and elements in Figma
 * @param server - The MCP server instance
 */
export function registerCreationTools(server: McpServer): void {
  // Create Rectangle Tool
  server.tool(
    "create_rectangle",
    "Create a new rectangle in Figma",
    {
      x: z.number().describe("X position"),
      y: z.number().describe("Y position"),
      width: z.number().describe("Width of the rectangle"),
      height: z.number().describe("Height of the rectangle"),
      name: z.string().optional().describe("Optional name for the rectangle"),
      parentId: z
        .string()
        .optional()
        .describe("Optional parent node ID to append the rectangle to"),
    },
    async ({ x, y, width, height, name, parentId }) => {
      try {
        const result = await sendCommandToFigma("create_rectangle", {
          x,
          y,
          width,
          height,
          name: name || "Rectangle",
          parentId,
        });
        return {
          content: [
            {
              type: "text",
              text: `Created rectangle "${JSON.stringify(result)}"`,
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error creating rectangle: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
        };
      }
    }
  );

  // Create Frame Tool
  server.tool(
    "create_frame",
    "Create a new frame in Figma",
    {
      x: z.number().describe("X position"),
      y: z.number().describe("Y position"),
      width: z.number().describe("Width of the frame"),
      height: z.number().describe("Height of the frame"),
      name: z.string().optional().describe("Optional name for the frame"),
      parentId: z
        .string()
        .optional()
        .describe("Optional parent node ID to append the frame to"),
      fillColor: z
        .object({
          r: z.number().min(0).max(1).describe("Red component (0-1)"),
          g: z.number().min(0).max(1).describe("Green component (0-1)"),
          b: z.number().min(0).max(1).describe("Blue component (0-1)"),
          a: z
            .number()
            .min(0)
            .max(1)
            .optional()
            .describe("Alpha component (0-1)"),
        })
        .optional()
        .describe("Fill color in RGBA format"),
      strokeColor: z
        .object({
          r: z.number().min(0).max(1).describe("Red component (0-1)"),
          g: z.number().min(0).max(1).describe("Green component (0-1)"),
          b: z.number().min(0).max(1).describe("Blue component (0-1)"),
          a: z
            .number()
            .min(0)
            .max(1)
            .optional()
            .describe("Alpha component (0-1)"),
        })
        .optional()
        .describe("Stroke color in RGBA format"),
      strokeWeight: z.number().positive().optional().describe("Stroke weight"),
    },
    async ({
      x,
      y,
      width,
      height,
      name,
      parentId,
      fillColor,
      strokeColor,
      strokeWeight,
    }) => {
      try {
        const result = await sendCommandToFigma("create_frame", {
          x,
          y,
          width,
          height,
          name: name || "Frame",
          parentId,
          fillColor: fillColor || { r: 1, g: 1, b: 1, a: 1 },
          strokeColor: strokeColor,
          strokeWeight: strokeWeight,
        });
        const typedResult = result as { name: string; id: string };
        return {
          content: [
            {
              type: "text",
              text: `Created frame "${typedResult.name}" with ID: ${typedResult.id}. Use the ID as the parentId to appendChild inside this frame.`,
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error creating frame: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
        };
      }
    }
  );

  // Create Text Tool
  server.tool(
    "create_text",
    "Create a new text element in Figma",
    {
      x: z.number().describe("X position"),
      y: z.number().describe("Y position"),
      text: z.string().describe("Text content"),
      fontSize: z.number().optional().describe("Font size (default: 14)"),
      fontWeight: z
        .number()
        .optional()
        .describe("Font weight (e.g., 400 for Regular, 700 for Bold)"),
      fontColor: z
        .object({
          r: z.number().min(0).max(1).describe("Red component (0-1)"),
          g: z.number().min(0).max(1).describe("Green component (0-1)"),
          b: z.number().min(0).max(1).describe("Blue component (0-1)"),
          a: z
            .number()
            .min(0)
            .max(1)
            .optional()
            .describe("Alpha component (0-1)"),
        })
        .optional()
        .describe("Font color in RGBA format"),
      name: z
        .string()
        .optional()
        .describe("Optional name for the text node by default following text"),
      parentId: z
        .string()
        .optional()
        .describe("Optional parent node ID to append the text to"),
    },
    async ({ x, y, text, fontSize, fontWeight, fontColor, name, parentId }) => {
      try {
        const result = await sendCommandToFigma("create_text", {
          x,
          y,
          text,
          fontSize: fontSize || 14,
          fontWeight: fontWeight || 400,
          fontColor: fontColor || { r: 0, g: 0, b: 0, a: 1 },
          name: name || "Text",
          parentId,
        });
        const typedResult = result as { name: string; id: string };
        return {
          content: [
            {
              type: "text",
              text: `Created text "${typedResult.name}" with ID: ${typedResult.id}`,
            },
          ],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error creating text: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
        };
      }
    }
  );

  // Create Ellipse Tool
  server.tool(
    "create_ellipse",
    "Create a new ellipse in Figma",
    {
      x: z.number().describe("X position"),
      y: z.number().describe("Y position"),
      width: z.number().describe("Width of the ellipse"),
      height: z.number().describe("Height of the ellipse"),
      name: z.string().optional().describe("Optional name for the ellipse"),
      parentId: z.string().optional().describe("Optional parent node ID to append the ellipse to"),
      fillColor: z
        .object({
          r: z.number().min(0).max(1).describe("Red component (0-1)"),
          g: z.number().min(0).max(1).describe("Green component (0-1)"),
          b: z.number().min(0).max(1).describe("Blue component (0-1)"),
          a: z.number().min(0).max(1).optional().describe("Alpha component (0-1)"),
        })
        .optional()
        .describe("Fill color in RGBA format"),
      strokeColor: z
        .object({
          r: z.number().min(0).max(1).describe("Red component (0-1)"),
          g: z.number().min(0).max(1).describe("Green component (0-1)"),
          b: z.number().min(0).max(1).describe("Blue component (0-1)"),
          a: z.number().min(0).max(1).optional().describe("Alpha component (0-1)"),
        })
        .optional()
        .describe("Stroke color in RGBA format"),
      strokeWeight: z.number().positive().optional().describe("Stroke weight"),
    },
    async ({ x, y, width, height, name, parentId, fillColor, strokeColor, strokeWeight }) => {
      try {
        const result = await sendCommandToFigma("create_ellipse", {
          x,
          y,
          width,
          height,
          name: name || "Ellipse",
          parentId,
          fillColor,
          strokeColor,
          strokeWeight,
        });
        
        const typedResult = result as { id: string, name: string };
        return {
          content: [
            {
              type: "text",
              text: `Created ellipse with ID: ${typedResult.id}`
            }
          ]
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error creating ellipse: ${error instanceof Error ? error.message : String(error)}`
            }
          ]
        };
      }
    }
  );

  // Create Polygon Tool
  server.tool(
    "create_polygon",
    "Create a new polygon in Figma",
    {
      x: z.number().describe("X position"),
      y: z.number().describe("Y position"),
      width: z.number().describe("Width of the polygon"),
      height: z.number().describe("Height of the polygon"),
      sides: z.number().min(3).optional().describe("Number of sides (default: 6)"),
      name: z.string().optional().describe("Optional name for the polygon"),
      parentId: z.string().optional().describe("Optional parent node ID to append the polygon to"),
      fillColor: z
        .object({
          r: z.number().min(0).max(1).describe("Red component (0-1)"),
          g: z.number().min(0).max(1).describe("Green component (0-1)"),
          b: z.number().min(0).max(1).describe("Blue component (0-1)"),
          a: z.number().min(0).max(1).optional().describe("Alpha component (0-1)"),
        })
        .optional()
        .describe("Fill color in RGBA format"),
      strokeColor: z
        .object({
          r: z.number().min(0).max(1).describe("Red component (0-1)"),
          g: z.number().min(0).max(1).describe("Green component (0-1)"),
          b: z.number().min(0).max(1).describe("Blue component (0-1)"),
          a: z.number().min(0).max(1).optional().describe("Alpha component (0-1)"),
        })
        .optional()
        .describe("Stroke color in RGBA format"),
      strokeWeight: z.number().positive().optional().describe("Stroke weight"),
    },
    async ({ x, y, width, height, sides, name, parentId, fillColor, strokeColor, strokeWeight }) => {
      try {
        const result = await sendCommandToFigma("create_polygon", {
          x,
          y,
          width,
          height,
          sides: sides || 6,
          name: name || "Polygon",
          parentId,
          fillColor,
          strokeColor,
          strokeWeight,
        });
        
        const typedResult = result as { id: string, name: string };
        return {
          content: [
            {
              type: "text",
              text: `Created polygon with ID: ${typedResult.id} and ${sides || 6} sides`
            }
          ]
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error creating polygon: ${error instanceof Error ? error.message : String(error)}`
            }
          ]
        };
      }
    }
  );

  // Create Star Tool
  server.tool(
    "create_star",
    "Create a new star in Figma",
    {
      x: z.number().describe("X position"),
      y: z.number().describe("Y position"),
      width: z.number().describe("Width of the star"),
      height: z.number().describe("Height of the star"),
      points: z.number().min(3).optional().describe("Number of points (default: 5)"),
      innerRadius: z.number().min(0.01).max(0.99).optional().describe("Inner radius ratio (0.01-0.99, default: 0.5)"),
      name: z.string().optional().describe("Optional name for the star"),
      parentId: z.string().optional().describe("Optional parent node ID to append the star to"),
      fillColor: z
        .object({
          r: z.number().min(0).max(1).describe("Red component (0-1)"),
          g: z.number().min(0).max(1).describe("Green component (0-1)"),
          b: z.number().min(0).max(1).describe("Blue component (0-1)"),
          a: z.number().min(0).max(1).optional().describe("Alpha component (0-1)"),
        })
        .optional()
        .describe("Fill color in RGBA format"),
      strokeColor: z
        .object({
          r: z.number().min(0).max(1).describe("Red component (0-1)"),
          g: z.number().min(0).max(1).describe("Green component (0-1)"),
          b: z.number().min(0).max(1).describe("Blue component (0-1)"),
          a: z.number().min(0).max(1).optional().describe("Alpha component (0-1)"),
        })
        .optional()
        .describe("Stroke color in RGBA format"),
      strokeWeight: z.number().positive().optional().describe("Stroke weight"),
    },
    async ({ x, y, width, height, points, innerRadius, name, parentId, fillColor, strokeColor, strokeWeight }) => {
      try {
        const result = await sendCommandToFigma("create_star", {
          x,
          y,
          width,
          height,
          points: points || 5,
          innerRadius: innerRadius || 0.5,
          name: name || "Star",
          parentId,
          fillColor,
          strokeColor,
          strokeWeight,
        });
        
        const typedResult = result as { id: string, name: string };
        return {
          content: [
            {
              type: "text",
              text: `Created star with ID: ${typedResult.id}, ${points || 5} points, and inner radius ratio of ${innerRadius || 0.5}`
            }
          ]
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error creating star: ${error instanceof Error ? error.message : String(error)}`
            }
          ]
        };
      }
    }
  );

  // Group Nodes Tool
  server.tool(
    "group_nodes",
    "Group nodes in Figma",
    {
      nodeIds: z.array(z.string()).describe("Array of IDs of the nodes to group"),
      name: z.string().optional().describe("Optional name for the group")
    },
    async ({ nodeIds, name }) => {
      try {
        const result = await sendCommandToFigma("group_nodes", { 
          nodeIds, 
          name 
        });
        
        const typedResult = result as { 
          id: string, 
          name: string, 
          type: string, 
          children: Array<{ id: string, name: string, type: string }> 
        };
        
        return {
          content: [
            {
              type: "text",
              text: `Nodes successfully grouped into "${typedResult.name}" with ID: ${typedResult.id}. The group contains ${typedResult.children.length} elements.`
            }
          ]
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error grouping nodes: ${error instanceof Error ? error.message : String(error)}`
            }
          ]
        };
      }
    }
  );

  // Ungroup Nodes Tool
  server.tool(
    "ungroup_nodes",
    "Ungroup nodes in Figma",
    {
      nodeId: z.string().describe("ID of the node (group or frame) to ungroup"),
    },
    async ({ nodeId }) => {
      try {
        const result = await sendCommandToFigma("ungroup_nodes", { nodeId });
        
        const typedResult = result as { 
          success: boolean, 
          ungroupedCount: number, 
          items: Array<{ id: string, name: string, type: string }> 
        };
        
        return {
          content: [
            {
              type: "text",
              text: `Node successfully ungrouped. ${typedResult.ungroupedCount} elements were released.`
            }
          ]
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error ungrouping node: ${error instanceof Error ? error.message : String(error)}`
            }
          ]
        };
      }
    }
  );

  // Clone Node Tool
  server.tool(
    "clone_node",
    "Clone an existing node in Figma",
    {
      nodeId: z.string().describe("The ID of the node to clone"),
      x: z.number().optional().describe("New X position for the clone"),
      y: z.number().optional().describe("New Y position for the clone")
    },
    async ({ nodeId, x, y }) => {
      try {
        const result = await sendCommandToFigma('clone_node', { nodeId, x, y });
        const typedResult = result as { name: string, id: string };
        return {
          content: [
            {
              type: "text",
              text: `Cloned node "${typedResult.name}" with new ID: ${typedResult.id}${x !== undefined && y !== undefined ? ` at position (${x}, ${y})` : ''}`
            }
          ]
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error cloning node: ${error instanceof Error ? error.message : String(error)}`
            }
          ]
        };
      }
    }
  );

  // Insert Child Tool
  server.tool(
    "insert_child",
    "Insert a child node inside a parent node in Figma",
    {
      parentId: z.string().describe("ID of the parent node where the child will be inserted"),
      childId: z.string().describe("ID of the child node to insert"),
      index: z.number().optional().describe("Optional index where to insert the child (if not specified, it will be added at the end)")
    },
    async ({ parentId, childId, index }) => {
      try {
        const result = await sendCommandToFigma("insert_child", { 
          parentId, 
          childId,
          index 
        });
        
        const typedResult = result as { 
          parentId: string,
          childId: string,
          index: number,
          success: boolean
        };
        
        return {
          content: [
            {
              type: "text",
              text: `Child node with ID: ${typedResult.childId} successfully inserted into parent node with ID: ${typedResult.parentId}${index !== undefined ? ` at position ${typedResult.index}` : ''}.`
            }
          ]
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error inserting child node: ${error instanceof Error ? error.message : String(error)}`
            }
          ]
        };
      }
    }
  );

  // Flatten Node Tool
  server.tool(
    "flatten_node",
    "Flatten a node in Figma (e.g., for boolean operations or converting to path)",
    {
      nodeId: z.string().describe("ID of the node to flatten"),
    },
    async ({ nodeId }) => {
      try {
        const result = await sendCommandToFigma("flatten_node", { nodeId });
        
        const typedResult = result as { 
          id: string, 
          name: string, 
          type: string 
        };
        
        return {
          content: [
            {
              type: "text",
              text: `Node "${typedResult.name}" flattened successfully. The new node has ID: ${typedResult.id} and is of type ${typedResult.type}.`
            }
          ]
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error flattening node: ${error instanceof Error ? error.message : String(error)}`
            }
          ]
        };
      }
    }
  );

  // Create Design from Schema Tool
  server.tool(
    "create_design_from_schema",
    "Create a complete design in Figma based on a JSON schema structure. This tool processes structured design data from Claude and creates all necessary frames, elements, and layouts.",
    {
      design: z.object({
        meta: z.object({
          version: z.string().optional(),
          name: z.string().describe("Design name"),
          description: z.string().optional().describe("Design description"),
          artboardSize: z.object({
            width: z.number().describe("Artboard width in pixels"),
            height: z.number().describe("Artboard height in pixels"),
          }),
          designSystem: z.object({
            colors: z.record(z.string().regex(/^#[0-9A-Fa-f]{6}$/)).optional().describe("Color palette with HEX values"),
            typography: z.record(z.any()).optional().describe("Typography definitions"),
            spacing: z.record(z.number()).optional().describe("Spacing scale")
          }).optional()
        }),
        rootFrame: z.object({
          type: z.enum(["frame", "component"]),
          name: z.string(),
          componentKey: z.string().optional(),
          layout: z.object({
            enabled: z.boolean().default(true),
            direction: z.enum(["horizontal", "vertical"]),
            spacing: z.number().default(0),
            padding: z.object({
              top: z.number().optional(),
              right: z.number().optional(),
              bottom: z.number().optional(),
              left: z.number().optional(),
              horizontal: z.number().optional(),
              vertical: z.number().optional(),
              all: z.number().optional(),
            }).optional()
          }).optional(),
          style: z.object({
            fill: z.array(z.object({
              type: z.literal("solid"),
              color: z.string().regex(/^#[0-9A-Fa-f]{6}$/)
            })).optional(),
            stroke: z.object({
              color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
              width: z.number().optional()
            }).optional(),
            cornerRadius: z.number().optional(),
            dimensions: z.object({
              width: z.number().optional(),
              height: z.number().optional(),
              x: z.number().optional(),
              y: z.number().optional(),
            }).optional()
          }).optional(),
          children: z.array(z.any()).optional() // Recursive structure, simplified for now
        })
      }).describe("Complete design structure following the JSON schema")
    },
    async ({ design }) => {
      try {
        // Validate the design structure
        const validation = validateSchemaDesign(design);
        if (!validation.valid) {
          return {
            content: [
              {
                type: "text",
                text: `Invalid design structure: ${validation.errors.join(", ")}`
              }
            ]
          };
        }

        try {
          // Create the root frame based on artboard size
          const rootFrame = await sendCommandToFigma("create_frame", {
            x: 0,
            y: 0,
            width: design.meta.artboardSize.width,
            height: design.meta.artboardSize.height,
            name: design.meta.name,
            fillColor: design.rootFrame.style?.fill?.[0]?.color
              ? (() => {
                  const hex = design.rootFrame.style.fill[0].color;
                  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
                  return result ? {
                    r: parseInt(result[1], 16) / 255,
                    g: parseInt(result[2], 16) / 255,
                    b: parseInt(result[3], 16) / 255,
                    a: 1
                  } : { r: 1, g: 1, b: 1, a: 1 };
                })()
              : { r: 1, g: 1, b: 1, a: 1 }
          }) as { id: string; name: string };

          const createdNodes = [{ id: rootFrame.id, name: rootFrame.name, type: "frame" }];
          let successCount = 1;

          // Process children if they exist
          if (design.rootFrame.children && design.rootFrame.children.length > 0) {
            for (const child of design.rootFrame.children) {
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
                    fillColor: child.style?.fill?.[0]?.color
                      ? (() => {
                          const hex = child.style.fill[0].color;
                          const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
                          return result ? {
                            r: parseInt(result[1], 16) / 255,
                            g: parseInt(result[2], 16) / 255,
                            b: parseInt(result[3], 16) / 255,
                            a: 1
                          } : undefined;
                        })()
                      : undefined,
                    strokeColor: child.style?.stroke?.color
                      ? (() => {
                          const hex = child.style.stroke.color;
                          const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
                          return result ? {
                            r: parseInt(result[1], 16) / 255,
                            g: parseInt(result[2], 16) / 255,
                            b: parseInt(result[3], 16) / 255,
                            a: 1
                          } : undefined;
                        })()
                      : undefined,
                    strokeWeight: child.style?.stroke?.width
                  }) as { id: string; name: string };
                } else if (child.type === "text") {
                  result = await sendCommandToFigma("create_text", {
                    x: child.style?.dimensions?.x || 0,
                    y: child.style?.dimensions?.y || 0,
                    text: (child as any).content || "Text",
                    name: child.name,
                    parentId: rootFrame.id,
                    fontColor: child.style?.fill?.[0]?.color
                      ? (() => {
                          const hex = child.style.fill[0].color;
                          const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
                          return result ? {
                            r: parseInt(result[1], 16) / 255,
                            g: parseInt(result[2], 16) / 255,
                            b: parseInt(result[3], 16) / 255,
                            a: 1
                          } : undefined;
                        })()
                      : undefined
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

                  // Process grandchildren for frames
                  if (child.type === "frame" && (child as any).children) {
                    for (const grandchild of (child as any).children) {
                      try {
                        let grandResult: { id: string; name: string } | null = null;

                        if (grandchild.type === "text") {
                          grandResult = await sendCommandToFigma("create_text", {
                            x: grandchild.style?.dimensions?.x || 0,
                            y: grandchild.style?.dimensions?.y || 0,
                            text: grandchild.content || "Text",
                            name: grandchild.name,
                            parentId: result.id,
                            fontColor: grandchild.style?.fill?.[0]?.color
                              ? (() => {
                                  const hex = grandchild.style.fill[0].color;
                                  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
                                  return result ? {
                                    r: parseInt(result[1], 16) / 255,
                                    g: parseInt(result[2], 16) / 255,
                                    b: parseInt(result[3], 16) / 255,
                                    a: 1
                                  } : undefined;
                                })()
                              : undefined
                          }) as { id: string; name: string };
                        } else if (grandchild.type === "frame") {
                          grandResult = await sendCommandToFigma("create_frame", {
                            x: grandchild.style?.dimensions?.x || 0,
                            y: grandchild.style?.dimensions?.y || 0,
                            width: grandchild.style?.dimensions?.width || 100,
                            height: grandchild.style?.dimensions?.height || 100,
                            name: grandchild.name,
                            parentId: result.id,
                            fillColor: grandchild.style?.fill?.[0]?.color
                              ? (() => {
                                  const hex = grandchild.style.fill[0].color;
                                  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
                                  return result ? {
                                    r: parseInt(result[1], 16) / 255,
                                    g: parseInt(result[2], 16) / 255,
                                    b: parseInt(result[3], 16) / 255,
                                    a: 1
                                  } : undefined;
                                })()
                              : undefined,
                            strokeColor: grandchild.style?.stroke?.color
                              ? (() => {
                                  const hex = grandchild.style.stroke.color;
                                  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
                                  return result ? {
                                    r: parseInt(result[1], 16) / 255,
                                    g: parseInt(result[2], 16) / 255,
                                    b: parseInt(result[3], 16) / 255,
                                    a: 1
                                  } : undefined;
                                })()
                              : undefined,
                            strokeWeight: grandchild.style?.stroke?.width
                          }) as { id: string; name: string };
                        }

                        if (grandResult) {
                          createdNodes.push({ id: grandResult.id, name: grandResult.name, type: grandchild.type });
                          successCount++;
                        }
                      } catch (grandchildError) {
                        console.warn(`Failed to create grandchild ${grandchild.name}:`, grandchildError);
                      }
                    }
                  }
                }
              } catch (childError) {
                console.warn(`Failed to create child ${child.name}:`, childError);
              }
            }
          }

          const nodesList = createdNodes
            .map(node => `• ${node.name} (ID: ${node.id})`)
            .join("\n");

          return {
            content: [
              {
                type: "text",
                text: `Successfully created design "${design.meta.name}" with ${successCount} elements\n\nRoot Frame ID: ${rootFrame.id}\n\nCreated Nodes:\n${nodesList}`
              }
            ]
          };
        } catch (processingError) {
          return {
            content: [
              {
                type: "text",
                text: `Error creating design: ${processingError instanceof Error ? processingError.message : String(processingError)}`
              }
            ]
          };
        }

      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error creating design from schema: ${error instanceof Error ? error.message : String(error)}`
            }
          ]
        };
      }
    }
  );
}