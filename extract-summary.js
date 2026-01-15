#!/usr/bin/env node

/**
 * Extract component summary from large component JSON file
 */

import fs from 'fs';

const filePath = '/Users/odkey/work/bassdrum/pj_tangity_ai_design/develop/claude-talk-to-figma-mcp/test/components/figma-components-1768398744774.json';

try {
  console.log('📖 Reading component file...');
  const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));

  console.log('🔍 Extracting components...');
  const components = data.sources?.local?.components || [];

  const summary = {
    exportDate: new Date().toISOString(),
    count: components.length,
    purpose: "Component summary extracted from full export",
    originalFile: "figma-components-1768398744774.json",
    components: components.map(component => ({
      id: component.id,
      name: component.name,
      type: component.type,
      key: component.key,
      description: component.description || "",
      tags: component.tags || [],
      hasProperties: !!component.properties,
      propertyCount: component.properties ? Object.keys(component.properties).length : 0,
      hasEditableContent: component.editable ? (
        component.editable.textNodes.length > 0 ||
        component.editable.properties.length > 0
      ) : false,
      editableSummary: component.editable ?
        `${component.editable.textNodes.length} texts, ${component.editable.properties.length} props, ${component.editable.fillLayers.length} fills`
        : "No editable data"
    }))
  };

  console.log(`📊 Component Summary (${summary.count} components)`);
  console.log(JSON.stringify(summary, null, 2));

} catch (error) {
  console.error('❌ Error:', error.message);
}