import { memo } from "react";
import { BaseNode } from "./BaseNode";
import type { IGPTNodeData } from "../../types";

export interface IGPTNodeProps {
  data: IGPTNodeData;
  selected?: boolean;
  isConnectable?: boolean;
  onDoubleClick?: () => void;
}

export const IGPTNode = memo<IGPTNodeProps>((props) => {
  return <BaseNode {...props} />;
});

IGPTNode.displayName = "IGPTNode";
