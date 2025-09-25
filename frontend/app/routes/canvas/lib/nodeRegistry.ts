// Import IGPT nodes
import fnolDataExtractionManifest from '../steps/igpt/fnol_data_extraction@1.0.0/manifest';
import fnolDataExtractionSchema from '../steps/igpt/fnol_data_extraction@1.0.0/schema.json';

import policeReportsManifest from '../steps/igpt/police_reports@1.0.0/manifest';
import policeReportsSchema from '../steps/igpt/police_reports@1.0.0/schema.json';

import medicalRecordsManifest from '../steps/igpt/medical_records@1.0.0/manifest';
import medicalRecordsSchema from '../steps/igpt/medical_records@1.0.0/schema.json';

import httpManifest from '../steps/http@1.0.0/manifest';
import httpSchema from '../steps/http@1.0.0/schema.json';

import conditionalSwitchManifest from '../steps/control/conditional_switch@1.0.0/manifest';
import conditionalSwitchSchema from '../steps/control/conditional_switch@1.0.0/schema.json';

import ifManifest from '../steps/control/if@1.0.0/manifest';
import ifSchema from '../steps/control/if@1.0.0/schema.json';

import humanInLoopManifest from '../steps/execution/human_in_loop@1.0.0/manifest';
import humanInLoopSchema from '../steps/execution/human_in_loop@1.0.0/schema.json';

import triggerRuleManifest from '../steps/trigger/trigger_rule@1.0.0/manifest';
import triggerRuleSchema from '../steps/trigger/trigger_rule@1.0.0/schema.json';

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
  'http@1.0.0': {
    ...httpManifest,
    schema: httpSchema,
    category: 'actions'
  },
  'control/conditional_switch@1.0.0': {
    ...conditionalSwitchManifest,
    schema: conditionalSwitchSchema,
    category: 'logic'
  },
  'control/if@1.0.0': {
    ...ifManifest,
    schema: ifSchema,
    category: 'logic'
  },
  'execution/human_in_loop@1.0.0': {
    ...humanInLoopManifest,
    schema: humanInLoopSchema,
    category: 'execution'
  },
  'trigger/trigger_rule@1.0.0': {
    ...triggerRuleManifest,
    schema: triggerRuleSchema,
    category: 'trigger'
  },
  // IGPT Nodes - Document Processing
  'igpt/fnol_data_extraction@1.0.0': {
    ...fnolDataExtractionManifest,
    schema: fnolDataExtractionSchema,
    category: 'processing'
  },
  'igpt/police_reports@1.0.0': {
    ...policeReportsManifest,
    schema: policeReportsSchema,
    category: 'processing'
  },
  'igpt/medical_records@1.0.0': {
    ...medicalRecordsManifest,
    schema: medicalRecordsSchema,
    category: 'processing'
  }
};

export function getNodeDefinition(nodeType: string): NodeDefinition | undefined {
  return nodeRegistry[nodeType];
}

export function getAllNodeTypes(): string[] {
  return Object.keys(nodeRegistry);
}

export function getNodesByCategory(): Record<string, Array<{ type: string; definition: NodeDefinition }>> {
  const categories: Record<string, Array<{ type: string; definition: NodeDefinition }>> = {};

  Object.entries(nodeRegistry).forEach(([type, definition]) => {
    if (!categories[definition.category]) {
      categories[definition.category] = [];
    }
    categories[definition.category].push({ type, definition });
  });

  return categories;
}
