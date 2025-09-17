import { memo } from "react";
import { BaseNode } from "./BaseNode";
import type { CaseNodeData } from "../../types";

export interface CaseNodeProps {
  data: CaseNodeData;
  selected?: boolean;
  isConnectable?: boolean;
  onDoubleClick?: () => void;
}

export const CaseNode = memo<CaseNodeProps>((props) => {
  return <BaseNode {...props} />;
});

CaseNode.displayName = "CaseNode";
