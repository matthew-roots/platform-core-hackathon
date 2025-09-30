import type { NodeDefinition } from "../../../lib/nodeRegistry";

const ManualFileUploadManifest: NodeDefinition = {
  title: "Manual File Upload",
  icon: "📁",
  controlFlow: null,
  schema: {}, // Will be populated from schema.json
  category: "trigger",
};

export default ManualFileUploadManifest;
