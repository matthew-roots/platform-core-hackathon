import { memo } from "react";
import { BaseNode } from "./BaseNode";
import type { TriggerNodeData } from "../../types";

export interface TriggerNodeProps {
  data: TriggerNodeData;
  selected?: boolean;
  isConnectable?: boolean;
  onDoubleClick?: () => void;
}

export const TriggerNode = memo<TriggerNodeProps>((props) => {
  return <BaseNode {...props} />;
});

TriggerNode.displayName = "TriggerNode";
