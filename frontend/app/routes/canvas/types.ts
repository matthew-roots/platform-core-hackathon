import type { Node } from "@xyflow/react";

export type NodeType = "trigger" | "igpt" | "human" | "http" | "case";

export interface NodeTemplate {
  id: string;
  type: string;
  title: string;
  description: string;
  icon: string; // This will now be the icon component name
}

export interface NodeCategory {
  id: string;
  title: string;
  icon: string; // This will now be the icon component name
  nodes: NodeTemplate[];
}

export interface BaseNodeData extends Record<string, unknown> {
  id: string;
  type: NodeType;
  label: string;
  isDraft?: boolean;
  // Configuration data will be added here later
  config?: Record<string, unknown>;
}

// export interface LogicNodeData extends BaseNodeData {
//   type: "logic";
//   logicType?: "if" | "case" | "for-each-loop" | "sleep" | "try-catch";
//   conditions?: Record<string, unknown>;
// }

export type CaseNodeCases = {
  caseName: string;
  condition: string;
  nextNodeId: string;
  operand1?: string;
  operator?: string;
  operand2?: string;
};

export interface CaseNodeData extends BaseNodeData {
  type: "case";
  logicType: "case";
  cases: CaseNodeCases[];
}

export interface TriggerNodeData extends BaseNodeData {
  type: "trigger";
  triggerType?: string;
}

export interface IGPTNodeData extends BaseNodeData {
  type: "igpt";
  modelConfig?: Record<string, unknown>;
}

export interface HumanNodeData extends BaseNodeData {
  type: "human";
  reviewConfig?: Record<string, unknown>;
}

export interface HTTPNodeData extends BaseNodeData {
  type: "http";
  endpoint?: string;
  method?: string;
}

export type CustomNodeData =
  | TriggerNodeData
  | IGPTNodeData
  | HumanNodeData
  | HTTPNodeData
  | CaseNodeData;

export type CustomNode = Node<CustomNodeData>;

export interface BaseNodeProps {
  data: CustomNodeData;
  selected?: boolean;
  isConnectable?: boolean;
  onDoubleClick?: () => void;
}
