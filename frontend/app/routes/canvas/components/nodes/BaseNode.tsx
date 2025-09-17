import { memo, useState, useCallback, JSX } from "react";
import { Handle, Position } from "@xyflow/react";
import { cx } from "../../../../utils/cx";
import type { BaseNodeProps, NodeType } from "../../types";
import { GitBranch01 } from "@untitledui/icons";
const nodeColors: Record<
  NodeType,
  { bg: string; border: string; text: string }
> = {
  trigger: {
    bg: "bg-blue-50",
    border: "border-blue-200",
    text: "text-blue-900",
  },
  igpt: {
    bg: "bg-purple-50",
    border: "border-purple-200",
    text: "text-purple-900",
  },
  human: {
    bg: "bg-orange-50",
    border: "border-orange-200",
    text: "text-orange-900",
  },
  http: {
    bg: "bg-green-50",
    border: "border-green-200",
    text: "text-green-900",
  },
  case: {
    bg: "bg-yellow-50",
    border: "border-yellow-200",
    text: "text-yellow-900",
  },
};

const nodeIcons: Record<NodeType, string | JSX.Element> = {
  trigger: "⚡",
  igpt: "🤖",
  human: "👤",
  http: "🌐",
  case: <GitBranch01 />,
};

export const BaseNode = memo<BaseNodeProps>(
  ({ data, selected, isConnectable = true, onDoubleClick }) => {
    const [isHovered, setIsHovered] = useState(false);

    const handleMouseEnter = useCallback(() => setIsHovered(true), []);
    const handleMouseLeave = useCallback(() => setIsHovered(false), []);
    const handleDoubleClick = useCallback(() => {
      onDoubleClick?.();
    }, [onDoubleClick]);

    const colors = nodeColors[data.type];

    const nodeClasses = cx(
      "group relative rounded-lg border-2 p-4 min-w-[200px] transition-all duration-200",
      colors.bg,
      colors.border,
      selected && "ring-2 ring-blue-500 ring-offset-2",
      isHovered && "shadow-md transform scale-[1.02]",
      data.isDraft && "border-dashed opacity-75 node-draft",
    );

    const labelClasses = cx("font-medium text-sm mb-1", colors.text);

    const typeClasses = cx(
      "text-xs uppercase tracking-wide font-semibold opacity-70",
      colors.text,
    );

    return (
      <div
        className={nodeClasses}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onDoubleClick={handleDoubleClick}
      >
        {/* Input Handle - Only show for non-trigger nodes */}
        {data.type !== "trigger" && (
          <Handle
            type="target"
            position={Position.Left}
            isConnectable={isConnectable}
            className="w-3 h-3 border-2 border-gray-300 bg-white"
          />
        )}

        <div className="flex items-center gap-2 mb-2">
          <span className="text-lg">{nodeIcons[data.type]}</span>
          <div className="flex-1">
            <div className={labelClasses}>{data.label}</div>
            <div className={typeClasses}>{data.type}</div>
          </div>
          {data.isDraft && (
            <div className="text-xs bg-yellow-100 text-yellow-800 px-2 py-1 rounded">
              Draft
            </div>
          )}
        </div>

        {/* Additional content can be rendered here by specific node types */}

        {/* Output Handle */}
        <Handle
          type="source"
          position={Position.Right}
          isConnectable={isConnectable}
          className="w-3 h-3 border-2 border-gray-300 bg-white"
        />
      </div>
    );
  },
);

BaseNode.displayName = "BaseNode";
