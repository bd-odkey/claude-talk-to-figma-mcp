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
  componentKey?: string;  // Optional for library components
  nodeId?: string;        // Optional for local components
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
 * Recursively process child nodes at any depth
 */
async function processChildren(
  children: DesignNode[],
  parentId: string,
  createdNodes: Array<{ id: string; name: string; type: string }>,
  depth: number,
  log: (message: string) => void
): Promise<number> {
  let successCount = 0;
  const indent = "  ".repeat(depth);

  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    log(`${indent}${i + 1}/${children.length} Creating: ${child.name} (${child.type})`);

    try {
      let result: { id: string; name: string } | null = null;

      // Create node based on type
      if (child.type === "frame") {
        result = await sendCommandToFigma("create_frame", {
          x: child.style?.dimensions?.x || 0,
          y: child.style?.dimensions?.y || 0,
          width: child.style?.dimensions?.width || 100,
          height: child.style?.dimensions?.height || 100,
          name: child.name,
          parentId,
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

        // Set auto-layout for frame if specified
        const layout = (child as any).layout;
        if (layout && (layout.enabled !== false)) {
          await sendCommandToFigma("set_auto_layout", {
            nodeId: result.id,
            layoutMode: layout.direction === "horizontal" ? "HORIZONTAL" : "VERTICAL",
            itemSpacing: layout.spacing || 0,
            paddingTop: layout.padding?.top || layout.padding?.vertical || layout.padding?.all || 0,
            paddingRight: layout.padding?.right || layout.padding?.horizontal || layout.padding?.all || 0,
            paddingBottom: layout.padding?.bottom || layout.padding?.vertical || layout.padding?.all || 0,
            paddingLeft: layout.padding?.left || layout.padding?.horizontal || layout.padding?.all || 0
          });
        }

      } else if (child.type === "text") {
        result = await sendCommandToFigma("create_text", {
          x: child.style?.dimensions?.x || 0,
          y: child.style?.dimensions?.y || 0,
          text: (child as any).content || "Text",
          name: child.name,
          parentId,
          fontColor: child.style?.fill?.[0]?.color ? hexToRgba(child.style.fill[0].color) : undefined
        }) as { id: string; name: string };

      } else if (child.type === "rectangle") {
        result = await sendCommandToFigma("create_rectangle", {
          x: child.style?.dimensions?.x || 0,
          y: child.style?.dimensions?.y || 0,
          width: child.style?.dimensions?.width || 100,
          height: child.style?.dimensions?.height || 100,
          name: child.name,
          parentId
        }) as { id: string; name: string };

        // Set fill color if specified
        if (child.style?.fill?.[0]?.color) {
          await sendCommandToFigma("set_fill_color", {
            nodeId: result.id,
            color: child.style.fill[0].color
          });
        }

        // Set corner radius if specified
        if (child.style?.cornerRadius) {
          await sendCommandToFigma("set_corner_radius", {
            nodeId: result.id,
            radius: child.style.cornerRadius
          });
        }

      } else if (child.type === "component-instance") {
        const componentChild = child as ComponentInstanceNode;
        result = await sendCommandToFigma("create_component_instance", {
          componentKey: componentChild.componentKey,
          nodeId: componentChild.nodeId,
          x: child.style?.dimensions?.x || 0,
          y: child.style?.dimensions?.y || 0,
          name: child.name,
          parentId,
          props: componentChild.props || {}
        }) as { id: string; name: string };
      }

      if (result) {
        createdNodes.push({ id: result.id, name: result.name, type: child.type });
        successCount++;
        log(`${indent}  ✅ Created: ${result.name}`);

        // Recursively process children if they exist
        if (child.children && child.children.length > 0) {
          log(`${indent}  📦 Processing ${child.children.length} nested elements...`);
          const nestedCount = await processChildren(
            child.children,
            result.id,
            createdNodes,
            depth + 1,
            log
          );
          successCount += nestedCount;
        }
      }
    } catch (childError) {
      log(`${indent}  ❌ Failed to create: ${child.name}: ${childError}`);
    }
  }

  return successCount;
}

/**
 * Main function to process a complete schema-based design with enhanced auto-layout support
 */
export async function processSchemaDesign(
  design: SchemaDesign,
  options?: {
    verbose?: boolean;
    onProgress?: (message: string) => void;
  }
): Promise<{
  success: boolean;
  rootFrameId: string;
  createdNodes: Array<{ id: string; name: string; type: string }>;
  message: string;
}> {
  const { verbose = false, onProgress } = options || {};
  const log = (message: string) => {
    if (verbose && onProgress) {
      onProgress(message);
    }
  };

  try {
    log(`🎨 Creating design: ${design.meta.name}`);
    log(`📐 Artboard size: ${design.meta.artboardSize.width}x${design.meta.artboardSize.height}`);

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

    log(`✅ Created root frame: ${rootFrame.name} (ID: ${rootFrame.id})`);

    // Set auto-layout for root frame if specified
    const rootFrameLayout = (design.rootFrame as any).layout;
    if (rootFrameLayout && (rootFrameLayout.enabled !== false)) {
      await sendCommandToFigma("set_auto_layout", {
        nodeId: rootFrame.id,
        layoutMode: rootFrameLayout.direction === "horizontal" ? "HORIZONTAL" : "VERTICAL",
        itemSpacing: rootFrameLayout.spacing || 0,
        paddingTop: rootFrameLayout.padding?.top || rootFrameLayout.padding?.vertical || rootFrameLayout.padding?.all || 0,
        paddingRight: rootFrameLayout.padding?.right || rootFrameLayout.padding?.horizontal || rootFrameLayout.padding?.all || 0,
        paddingBottom: rootFrameLayout.padding?.bottom || rootFrameLayout.padding?.vertical || rootFrameLayout.padding?.all || 0,
        paddingLeft: rootFrameLayout.padding?.left || rootFrameLayout.padding?.horizontal || rootFrameLayout.padding?.all || 0
      });
      log(`🔧 Set auto-layout for root frame: ${rootFrameLayout.direction}`);
    }

    const createdNodes = [{ id: rootFrame.id, name: rootFrame.name, type: "frame" }];
    let successCount = 1;

    // Process children recursively
    if (design.rootFrame.children && design.rootFrame.children.length > 0) {
      log(`📦 Processing ${design.rootFrame.children.length} child elements...`);
      const childrenCount = await processChildren(
        design.rootFrame.children,
        rootFrame.id,
        createdNodes,
        1,
        log
      );
      successCount += childrenCount;
    }

    const message = `Successfully created design "${design.meta.name}" with ${successCount} elements`;
    log(`🎉 ${message}`);

    return {
      success: true,
      rootFrameId: rootFrame.id,
      createdNodes,
      message
    };

  } catch (error) {
    const message = `Error creating design: ${error instanceof Error ? error.message : String(error)}`;
    log(`❌ ${message}`);
    return {
      success: false,
      rootFrameId: "",
      createdNodes: [],
      message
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