import { sendCommandToFigma } from "./websocket.js";

/**
 * Schema-based design processing utilities
 * Handles conversion from JSON schema format to Figma commands
 */

// Type definitions for schema structures
interface DesignMeta {
  version?: string;
  name: string;
  description?: string;
  artboardSize: {
    width: number;
    height: number;
  };
  designSystem?: {
    colors?: Record<string, string>;
    typography?: Record<string, any>;
    spacing?: Record<string, number>;
  };
}

interface AutoLayout {
  enabled?: boolean;
  direction: "horizontal" | "vertical";
  spacing?: number;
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
  fill?: Array<{
    type: "solid";
    color: string;
  }>;
  stroke?: {
    color: string;
    width?: number;
  };
  cornerRadius?: number;
  dimensions?: {
    width?: number;
    height?: number;
    x?: number;
    y?: number;
  };
}

interface BaseNode {
  type: string;
  name: string;
  style?: NodeStyle;
  children?: DesignNode[];
}

interface FrameNode extends BaseNode {
  type: "frame" | "component";
  componentKey?: string;
  layout?: AutoLayout;
}

interface TextNode extends BaseNode {
  type: "text";
  content: string;
}

interface ElementNode extends BaseNode {
  type: "rectangle";
}

interface ComponentInstanceNode extends BaseNode {
  type: "component-instance";
  componentKey: string;
  props?: Record<string, string>;
}

type DesignNode = FrameNode | TextNode | ElementNode | ComponentInstanceNode;

interface SchemaDesign {
  meta: DesignMeta;
  rootFrame: DesignNode;
}

/**
 * Convert HEX color to RGBA format expected by Figma
 */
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

/**
 * Calculate padding values from schema padding object
 */
function calculatePadding(padding?: AutoLayout['padding']): {
  top: number;
  right: number;
  bottom: number;
  left: number;
} {
  if (!padding) {
    return { top: 0, right: 0, bottom: 0, left: 0 };
  }

  const base = padding.all || 0;
  const horizontal = padding.horizontal !== undefined ? padding.horizontal : base;
  const vertical = padding.vertical !== undefined ? padding.vertical : base;

  return {
    top: padding.top !== undefined ? padding.top : vertical,
    right: padding.right !== undefined ? padding.right : horizontal,
    bottom: padding.bottom !== undefined ? padding.bottom : vertical,
    left: padding.left !== undefined ? padding.left : horizontal,
  };
}

/**
 * Process a single design node and create it in Figma
 */
async function processNode(
  node: DesignNode,
  parentId?: string,
  x: number = 0,
  y: number = 0
): Promise<{ id: string; name: string }> {
  let result: any;

  // Extract style properties
  const fillColor = node.style?.fill?.[0]?.color
    ? hexToRgba(node.style.fill[0].color)
    : undefined;

  const strokeColor = node.style?.stroke?.color
    ? hexToRgba(node.style.stroke.color)
    : undefined;

  const strokeWeight = node.style?.stroke?.width;

  const dimensions = node.style?.dimensions;
  const width = dimensions?.width || 100;
  const height = dimensions?.height || 100;
  const nodeX = dimensions?.x !== undefined ? dimensions.x : x;
  const nodeY = dimensions?.y !== undefined ? dimensions.y : y;

  switch (node.type) {
    case "frame":
    case "component":
      result = await sendCommandToFigma("create_frame", {
        x: nodeX,
        y: nodeY,
        width,
        height,
        name: node.name,
        parentId,
        fillColor,
        strokeColor,
        strokeWeight,
      });
      break;

    case "text":
      const textNode = node as TextNode;
      result = await sendCommandToFigma("create_text", {
        x: nodeX,
        y: nodeY,
        text: textNode.content,
        name: node.name,
        parentId,
        fontColor: fillColor,
      });
      break;

    case "rectangle":
      result = await sendCommandToFigma("create_rectangle", {
        x: nodeX,
        y: nodeY,
        width,
        height,
        name: node.name,
        parentId,
      });

      // Apply styling after creation if needed
      if (fillColor || strokeColor) {
        // Note: styling will need to be applied via modification tools
      }
      break;

    case "component-instance":
      const instanceNode = node as ComponentInstanceNode;
      // Component instances require special handling
      // This would need to be implemented when component system is ready
      throw new Error(`Component instances not yet supported: ${instanceNode.componentKey}`);

    default:
      throw new Error(`Unsupported node type: ${(node as any).type}`);
  }

  return result as { id: string; name: string };
}

/**
 * Process children nodes with auto-layout if enabled
 */
async function processChildren(
  children: DesignNode[],
  parentId: string,
  layout?: AutoLayout
): Promise<Array<{ id: string; name: string }>> {
  if (!children || children.length === 0) {
    return [];
  }

  const results: Array<{ id: string; name: string }> = [];
  const padding = calculatePadding(layout?.padding);
  const spacing = layout?.spacing || 0;

  let currentX = padding.left;
  let currentY = padding.top;

  for (let i = 0; i < children.length; i++) {
    const child = children[i];

    // Calculate position based on layout direction
    let x = currentX;
    let y = currentY;

    if (child.style?.dimensions?.x !== undefined) {
      x = child.style.dimensions.x;
    }
    if (child.style?.dimensions?.y !== undefined) {
      y = child.style.dimensions.y;
    }

    const result = await processNode(child, parentId, x, y);
    results.push(result);

    // Process nested children
    if (child.children && child.children.length > 0) {
      const frameNode = child as FrameNode;
      await processChildren(child.children, result.id, frameNode.layout);
    }

    // Update position for next child if auto-layout is enabled
    if (layout?.enabled) {
      const childWidth = child.style?.dimensions?.width || 100;
      const childHeight = child.style?.dimensions?.height || 100;

      if (layout.direction === "horizontal") {
        currentX += childWidth + spacing;
      } else {
        currentY += childHeight + spacing;
      }
    }
  }

  return results;
}

/**
 * Main function to process a complete schema-based design
 */
export async function processSchemaDesign(design: SchemaDesign): Promise<{
  success: boolean;
  rootFrameId: string;
  createdNodes: Array<{ id: string; name: string; type: string }>;
  message: string;
}> {
  try {
    // Create the root frame based on artboard size
    const rootFrame = await sendCommandToFigma("create_frame", {
      x: 0,
      y: 0,
      width: design.meta.artboardSize.width,
      height: design.meta.artboardSize.height,
      name: design.meta.name,
      fillColor: { r: 1, g: 1, b: 1, a: 1 }, // Default white background
    }) as { id: string; name: string };

    const createdNodes: Array<{ id: string; name: string; type: string }> = [
      { id: rootFrame.id, name: rootFrame.name, type: "frame" }
    ];

    // Process children of the root frame
    if (design.rootFrame.children && design.rootFrame.children.length > 0) {
      const frameNode = design.rootFrame as FrameNode;
      const childResults = await processChildren(
        design.rootFrame.children,
        rootFrame.id,
        frameNode.layout
      );

      // Add child nodes to results
      childResults.forEach(child => {
        createdNodes.push({
          id: child.id,
          name: child.name,
          type: "child" // We could be more specific here
        });
      });
    }

    return {
      success: true,
      rootFrameId: rootFrame.id,
      createdNodes,
      message: `Successfully created design "${design.meta.name}" with ${createdNodes.length} elements`
    };

  } catch (error) {
    return {
      success: false,
      rootFrameId: "",
      createdNodes: [],
      message: `Error processing design: ${error instanceof Error ? error.message : String(error)}`
    };
  }
}

/**
 * Validate a schema design structure
 */
export function validateSchemaDesign(design: any): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  // Check required top-level properties
  if (!design.meta) {
    errors.push("Missing 'meta' property");
  } else {
    if (!design.meta.name) {
      errors.push("Missing 'meta.name' property");
    }
    if (!design.meta.artboardSize) {
      errors.push("Missing 'meta.artboardSize' property");
    } else {
      if (typeof design.meta.artboardSize.width !== "number") {
        errors.push("'meta.artboardSize.width' must be a number");
      }
      if (typeof design.meta.artboardSize.height !== "number") {
        errors.push("'meta.artboardSize.height' must be a number");
      }
    }
  }

  if (!design.rootFrame) {
    errors.push("Missing 'rootFrame' property");
  } else {
    if (!design.rootFrame.type) {
      errors.push("Missing 'rootFrame.type' property");
    }
    if (!design.rootFrame.name) {
      errors.push("Missing 'rootFrame.name' property");
    }
  }

  return {
    valid: errors.length === 0,
    errors
  };
}