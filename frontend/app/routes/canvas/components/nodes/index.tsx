import { memo } from "react";
import { TriggerNode } from "./TriggerNode";
import { IGPTNode } from "./IGPTNode";
import { HumanNode } from "./HumanNode";
import { HTTPNode } from "./HTTPNode";
import { CaseNode } from "./CaseNode";
import type { CustomNodeData, NodeType } from "../../types";

interface NodeFactoryProps {
  data: CustomNodeData;
  selected?: boolean;
  isConnectable?: boolean;
}

export const NodeFactory = memo<NodeFactoryProps>((props) => {
  const { data } = props;

  switch (data.type) {
    case "trigger":
      return <TriggerNode {...props} data={data} />;
    case "igpt":
      return <IGPTNode {...props} data={data} />;
    case "human":
      return <HumanNode {...props} data={data} />;
    case "http":
      return <HTTPNode {...props} data={data} />;
    case "case":
      return <CaseNode {...props} data={data} />;
    default:
      // TypeScript exhaustiveness check
      return null;
  }
});

NodeFactory.displayName = "NodeFactory";

// Node type definitions for ReactFlow
export const nodeTypes = {
  trigger: TriggerNode,
  igpt: IGPTNode,
  human: HumanNode,
  http: HTTPNode,
  case: CaseNode,
};

// Utility function to create node data
export const createNodeData = (
  type: NodeType,
  label: string,
  overrides: Partial<CustomNodeData> = {},
): CustomNodeData => {
  const baseData = {
    id: `${type}-${Date.now()}`,
    type,
    label,
    isDraft: false,
    ...overrides,
  };

  switch (type) {
    case "trigger":
      return { ...baseData, type: "trigger" } as CustomNodeData;
    case "igpt":
      return { ...baseData, type: "igpt" } as CustomNodeData;
    case "human":
      return { ...baseData, type: "human" } as CustomNodeData;
    case "http":
      return { ...baseData, type: "http" } as CustomNodeData;
    case "case":
      return {
        ...baseData,
        type: "case",
        logicType: "case",
      } as CustomNodeData;
    default:
      throw new Error(`Unknown node type: ${type}`);
  }
};

// Re-export types and components
export type {
  NodeType,
  BaseNodeData,
  TriggerNodeData,
  IGPTNodeData,
  HumanNodeData,
  HTTPNodeData,
  CustomNodeData,
  CustomNode,
  BaseNodeProps,
} from "../../types";

export { BaseNode } from "./BaseNode";
export { TriggerNode } from "./TriggerNode";
export { IGPTNode } from "./IGPTNode";
export { HumanNode } from "./HumanNode";
export { HTTPNode } from "./HTTPNode";
