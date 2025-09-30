// Import IGPT nodes
import fnolDataExtractionManifest from "../steps/igpt/classification@1.0.0/manifest";
import fnolDataExtractionSchema from "../steps/igpt/classification@1.0.0/schema.json";

import docClassificationExtractionManifest from "../steps/igpt/doc-classification-and-extraction@1.0.0/manifest";
import docClassificationExtractionSchema from "../steps/igpt/doc-classification-and-extraction@1.0.0/schema.json";

import httpManifest from "../steps/http@1.0.0/manifest";
import httpSchema from "../steps/http@1.0.0/schema.json";

import conditionalSwitchManifest from "../steps/control/conditional_switch@1.0.0/manifest";
import conditionalSwitchSchema from "../steps/control/conditional_switch@1.0.0/schema.json";

import ifManifest from "../steps/control/if@1.0.0/manifest";
import ifSchema from "../steps/control/if@1.0.0/schema.json";

import humanInLoopManifest from "../steps/execution/human_in_loop@1.0.0/manifest";
import humanInLoopSchema from "../steps/execution/human_in_loop@1.0.0/schema.json";

import triggerRuleManifest from "../steps/trigger/trigger_rule@1.0.0/manifest";
import triggerRuleSchema from "../steps/trigger/trigger_rule@1.0.0/schema.json";

import manualFileUploadManifest from "../steps/trigger/manual_file_upload@1.0.0/manifest";
import manualFileUploadSchema from "../steps/trigger/manual_file_upload@1.0.0/schema.json";

export interface NodeDefinition {
  title: string;
  icon: string;
  controlFlow: string | null;
  schema: any;
  category: string;
}

export interface NodeRegistry {
  [key: string]: NodeDefinition;
}

// Build the registry
export const nodeRegistry: NodeRegistry = {
  "HTTP Request": {
    ...httpManifest,
    schema: httpSchema,
    category: "actions",
  },
  Switch: {
    ...conditionalSwitchManifest,
    schema: conditionalSwitchSchema,
    category: "logic",
  },
  "If Logic": {
    ...ifManifest,
    schema: ifSchema,
    category: "logic",
  },
  "Human in the Loop": {
    ...humanInLoopManifest,
    schema: humanInLoopSchema,
    category: "execution",
  },
  Trigger: {
    ...triggerRuleManifest,
    schema: triggerRuleSchema,
    category: "trigger",
  },
  "Manual File Upload": {
    ...manualFileUploadManifest,
    schema: manualFileUploadSchema,
    category: "trigger",
  },
  // IGPT Nodes - Document Processing
  "IGPT: Classification": {
    ...fnolDataExtractionManifest,
    schema: fnolDataExtractionSchema,
    category: "processing",
  },
  "iGPT: Document Classification and Extraction": {
    ...docClassificationExtractionManifest,
    schema: docClassificationExtractionSchema,
    category: "processing",
  },
};

// Create a mapping from display names to technical type identifiers
export const nodeTypeMapping: Record<string, string> = {
  "HTTP Request": "http@1.0.0",
  "Switch": "control/conditional_switch@1.0.0",
  "If Logic": "control/if@1.0.0",
  "Human in the Loop": "execution/human_in_loop@1.0.0",
  "Trigger": "trigger/trigger_rule@1.0.0",
  "Manual File Upload": "trigger/manual_file_upload@1.0.0",
  "IGPT: Classification": "igpt/classification@1.0.0",
  "iGPT: Document Classification and Extraction": "igpt/doc-classification-and-extraction@1.0.0",
};

// Create reverse mapping from technical types to display names
export const reverseNodeTypeMapping: Record<string, string> = Object.fromEntries(
  Object.entries(nodeTypeMapping).map(([displayName, techType]) => [techType, displayName])
);

export function getNodeDefinition(
  nodeType: string,
): NodeDefinition | undefined {
  return nodeRegistry[nodeType];
}

export function getAllNodeTypes(): string[] {
  return Object.keys(nodeRegistry);
}

export function getNodesByCategory(): Record<
  string,
  Array<{ type: string; definition: NodeDefinition }>
> {
  const categories: Record<
    string,
    Array<{ type: string; definition: NodeDefinition }>
  > = {};

  Object.entries(nodeRegistry).forEach(([type, definition]) => {
    if (!categories[definition.category]) {
      categories[definition.category] = [];
    }
    categories[definition.category].push({ type, definition });
  });

  return categories;
}
