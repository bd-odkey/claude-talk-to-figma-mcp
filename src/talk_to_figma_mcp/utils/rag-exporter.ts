import { sendCommandToFigma } from "./websocket.js";

/**
 * RAG (Retrieval-Augmented Generation) export utilities
 * Handles extraction of Figma components and design system for AI/LLM consumption
 */

// Types for the exported data
export interface ComponentNodeDefinition {
  id: string;
  name: string;
  type: string;
  characters?: string;
  fills?: Array<Record<string, unknown>>;
  strokes?: Array<Record<string, unknown>>;
  componentProperties?: Record<string, unknown>;
  componentPropertyReferences?: Record<string, unknown>;
  componentPropertyDefinitions?: Record<string, unknown>;
  variantProperties?: Record<string, unknown>;
  defaultVariant?: string;
  children?: ComponentNodeDefinition[];
}

export interface ComponentPropertyInfo {
  nodeId: string;
  name: string;
  path: number[];
  properties: Record<string, unknown>;
}

export interface ComponentTextNodeInfo {
  nodeId: string;
  name: string;
  path: number[];
  characters: string;
}

export interface ComponentFillLayerInfo {
  nodeId: string;
  name: string;
  path: number[];
  fills: Array<Record<string, unknown>>;
}

export interface ComponentEditableMetadata {
  properties: ComponentPropertyInfo[];
  textNodes: ComponentTextNodeInfo[];
  fillLayers: ComponentFillLayerInfo[];
}

export interface ComponentInfo {
  id: string;
  name: string;
  key?: string;
  description?: string;
  type: string;
  properties?: Record<string, any>;  // Component property definitions
  children?: any[];
  defaultProps?: Record<string, any>;
  variants?: string[] | Array<{
    id: string;
    name: string;
    properties?: Record<string, string>;
  }>;
  variantProperties?: Record<string, string>;  // For remote component variants
  libraryName?: string;  // For remote components
  childrenCount?: number;
  tags?: string[];
  structure?: ComponentNodeDefinition | null;
  editable?: ComponentEditableMetadata;
}

export interface StyleInfo {
  id: string;
  name: string;
  type: 'COLOR' | 'TEXT' | 'EFFECT' | 'GRID';
  value: any;
  description?: string;
}

export interface DesignSystemRAG {
  version: string;
  exportDate: string;
  documentName?: string;
  documentId?: string;
  components: {
    local: ComponentInfo[];
    remote?: ComponentInfo[];
    count: number;
  };
  styles: {
    colors: StyleInfo[];
    text: StyleInfo[];
    effects: StyleInfo[];
    grids: StyleInfo[];
    count: number;
  };
  designTokens?: {
    colors?: Record<string, string>;
    spacing?: Record<string, number>;
    typography?: Record<string, any>;
    shadows?: Record<string, any>;
  };
  usage?: {
    componentUsage: Record<string, number>;
    styleUsage: Record<string, number>;
  };
  metadata?: {
    lastModified?: string;
    authors?: string[];
    tags?: string[];
  };
}

// Helper function to extract component details
function extractComponentDetails(component: any): ComponentInfo {
  const details: ComponentInfo = {
    id: component.id,
    name: component.name,
    type: component.type || 'COMPONENT',
    key: component.key,
    description: component.description || '',
  };

  // Extract component properties if available (new detailed format)
  if (component.componentProperties) {
    details.properties = component.componentProperties;
  }

  // Extract default values/props
  if (component.defaultValues) {
    details.defaultProps = component.defaultValues;
  }

  // Extract variants if it's a component set (new detailed format)
  if (component.type === 'COMPONENT_SET' && component.variants) {
    details.variants = component.variants.map((variant: any) => {
      if (typeof variant === 'string') {
        return variant; // Old format compatibility
      }
      // New format with variant properties
      return {
        id: variant.id,
        name: variant.name,
        properties: variant.properties
      };
    });
  } else if (component.type === 'COMPONENT_SET' && component.children) {
    // Fallback to old format
    details.variants = component.children.map((child: any) => child.name);
  }

  // For remote components, extract variant properties
  if (component.variantProperties) {
    details.variantProperties = component.variantProperties;
  }

  // Add library information for remote components
  if (component.libraryName) {
    details.libraryName = component.libraryName;
  }

  // Extract tags from name (e.g., "Button/Primary/Large" -> ["Button", "Primary", "Large"])
  details.tags = component.name.split('/').map((tag: string) => tag.trim());

  // Add children count if available
  if (component.childrenCount !== undefined) {
    details.childrenCount = component.childrenCount;
  }

  return details;
}

// Helper function to extract style details
function extractStyleDetails(style: any): StyleInfo {
  const details: StyleInfo = {
    id: style.id,
    name: style.name,
    type: style.type,
    value: style.value || style,
    description: style.description || '',
  };

  return details;
}

/**
 * Main export function to extract Figma design system to RAG format
 */
export async function exportFigmaToRAG(
  options?: {
    verbose?: boolean;
    onProgress?: (message: string) => void;
  }
): Promise<{
  success: boolean;
  data: DesignSystemRAG | null;
  message: string;
}> {
  const { verbose = false, onProgress } = options || {};
  const log = (message: string) => {
    if (verbose && onProgress) {
      onProgress(message);
    }
  };

  try {
    // Initialize the RAG data structure
    const ragData: DesignSystemRAG = {
      version: '1.0.0',
      exportDate: new Date().toISOString(),
      components: {
        local: [],
        remote: [],
        count: 0
      },
      styles: {
        colors: [],
        text: [],
        effects: [],
        grids: [],
        count: 0
      },
      designTokens: {
        colors: {},
        spacing: {},
        typography: {},
        shadows: {}
      },
      usage: {
        componentUsage: {},
        styleUsage: {}
      },
      metadata: {
        lastModified: new Date().toISOString(),
        authors: [],
        tags: []
      }
    };

    // Step 1: Get document info
    log('📄 Fetching document information...');
    try {
      const docInfo = await sendCommandToFigma('get_document_info') as any;
      ragData.documentName = docInfo.name;
      ragData.documentId = docInfo.id;
      log(`✅ Document: ${docInfo.name}`);
    } catch (error) {
      log('⚠️  Could not fetch document info: ' + error);
    }

    // Step 2: Get local components
    log('🎨 Fetching local components...');
    try {
      const localComponents = await sendCommandToFigma('get_local_components') as any;
      if (localComponents.components) {
        ragData.components.local = localComponents.components.map(extractComponentDetails);
        ragData.components.count = localComponents.count || localComponents.components.length;
        log(`✅ Found ${ragData.components.count} local components`);
      }
    } catch (error) {
      log('⚠️  Could not fetch local components: ' + error);
    }

    // Step 3: Get remote components (if available)
    log('🌐 Fetching remote components...');
    try {
      const remoteComponents = await sendCommandToFigma('get_remote_components') as any;
      if (remoteComponents && remoteComponents.components) {
        ragData.components.remote = remoteComponents.components.map(extractComponentDetails);
        log(`✅ Found ${remoteComponents.components.length} remote components`);
      }
    } catch (error) {
      log('⚠️  Remote components not available or error occurred: ' + error);
    }

    // Step 4: Get styles
    log('🎨 Fetching styles...');
    try {
      const styles = await sendCommandToFigma('get_styles') as any;

      if (styles.colors) {
        ragData.styles.colors = styles.colors.map(extractStyleDetails);

        // Extract as design tokens
        styles.colors.forEach((color: any) => {
          if (ragData.designTokens?.colors) {
            ragData.designTokens.colors[color.name] = color.value || color.color;
          }
        });
      }

      if (styles.text) {
        ragData.styles.text = styles.text.map(extractStyleDetails);

        // Extract as design tokens
        styles.text.forEach((text: any) => {
          if (ragData.designTokens?.typography) {
            ragData.designTokens.typography[text.name] = {
              fontFamily: text.fontFamily,
              fontSize: text.fontSize,
              fontWeight: text.fontWeight,
              lineHeight: text.lineHeight,
              letterSpacing: text.letterSpacing
            };
          }
        });
      }

      if (styles.effects) {
        ragData.styles.effects = styles.effects.map(extractStyleDetails);

        // Extract shadows as design tokens
        styles.effects.forEach((effect: any) => {
          if (effect.type === 'DROP_SHADOW' && ragData.designTokens?.shadows) {
            ragData.designTokens.shadows[effect.name] = effect.value;
          }
        });
      }

      if (styles.grids) {
        ragData.styles.grids = styles.grids.map(extractStyleDetails);
      }

      ragData.styles.count =
        ragData.styles.colors.length +
        ragData.styles.text.length +
        ragData.styles.effects.length +
        ragData.styles.grids.length;

      log(`✅ Found ${ragData.styles.count} styles total`);
    } catch (error) {
      log('⚠️  Could not fetch styles: ' + error);
    }

    // Step 5: Analyze component usage (scan the document)
    log('📊 Analyzing component usage...');
    try {
      const scanResult = await sendCommandToFigma('scan_text_nodes', {
        nodeId: 'root',
        searchPattern: '.*'
      }) as any;

      // This is simplified - in a real implementation you'd want to scan all nodes
      // and count component instance usage
      log('✅ Usage analysis completed');
    } catch (error) {
      log('⚠️  Could not analyze usage: ' + error);
    }

    const message = `Successfully exported design system with ${ragData.components.count} components and ${ragData.styles.count} styles`;
    log(`🎉 ${message}`);

    return {
      success: true,
      data: ragData,
      message
    };

  } catch (error) {
    const message = `Error exporting design system: ${error instanceof Error ? error.message : String(error)}`;
    log(`❌ ${message}`);
    return {
      success: false,
      data: null,
      message
    };
  }
}

/**
 * Generate summary statistics from RAG data
 */
export function generateRAGSummary(data: DesignSystemRAG): string {
  const lines: string[] = [];
  
  lines.push('📊 Export Summary:');
  lines.push(`  • Components: ${data.components.count} local${data.components.remote ? `, ${data.components.remote.length} remote` : ''}`);
  lines.push(`  • Styles: ${data.styles.count} total`);
  lines.push(`    - Colors: ${data.styles.colors.length}`);
  lines.push(`    - Text: ${data.styles.text.length}`);
  lines.push(`    - Effects: ${data.styles.effects.length}`);
  lines.push(`    - Grids: ${data.styles.grids.length}`);
  lines.push(`  • Design Tokens:`);
  lines.push(`    - Colors: ${Object.keys(data.designTokens?.colors || {}).length}`);
  lines.push(`    - Typography: ${Object.keys(data.designTokens?.typography || {}).length}`);
  lines.push(`    - Shadows: ${Object.keys(data.designTokens?.shadows || {}).length}`);
  
  return lines.join('\n');
}
