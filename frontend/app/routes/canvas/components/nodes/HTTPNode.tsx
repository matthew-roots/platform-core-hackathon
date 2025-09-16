import { memo } from "react";
import { BaseNode } from "./BaseNode";
import type { HTTPNodeData } from "../../types";

export interface HTTPNodeProps {
  data: HTTPNodeData;
  selected?: boolean;
  isConnectable?: boolean;
  onDoubleClick?: () => void;
}

export const HTTPNode = memo<HTTPNodeProps>((props) => {
  return <BaseNode {...props} />;
});

HTTPNode.displayName = "HTTPNode";
