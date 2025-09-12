import { memo } from "react";
import { BaseNode } from "./BaseNode";
import type { HumanNodeData } from "../../types";

export interface HumanNodeProps {
  data: HumanNodeData;
  selected?: boolean;
  isConnectable?: boolean;
  onDoubleClick?: () => void;
}

export const HumanNode = memo<HumanNodeProps>((props) => {
  return <BaseNode {...props} />;
});

HumanNode.displayName = "HumanNode";
