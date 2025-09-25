import React from "react";
import { Handle, Position } from "@xyflow/react";
import { getNodeDefinition } from "../lib/nodeRegistry";
import type { NodeData } from "../lib/workflow-transformer";

interface CustomNodeProps {
  id: string;
  data: NodeData;
  selected?: boolean;
}

const categoryColors = {
  trigger: "bg-blue-100 border-blue-300 text-blue-900",
  triggers: "bg-blue-100 border-blue-300 text-blue-900",
  processing: "bg-purple-100 border-purple-300 text-purple-900",
  "document-processing": "bg-purple-100 border-purple-300 text-purple-900",
  logic: "bg-orange-100 border-orange-300 text-orange-900",
  actions: "bg-green-100 border-green-300 text-green-900",
  execution: "bg-red-100 border-red-300 text-red-900",
  default: "bg-gray-100 border-gray-300 text-gray-900",
};

export function NodeWrapper({ id, data, selected }: CustomNodeProps) {
  const nodeDefinition = getNodeDefinition(data.type);

  if (!nodeDefinition) {
    return (
      <div className="px-4 py-2 shadow-md rounded-md bg-red-100 border-2 border-red-300">
        <div className="text-red-900 font-bold">Unknown Node</div>
        <Handle type="target" position={Position.Left} />
        <Handle type="source" position={Position.Right} />
      </div>
    );
  }

  const isSwitch = nodeDefinition.controlFlow === "switch";
  const isIf = nodeDefinition.controlFlow === "if";
  const isTrigger = nodeDefinition.category === "trigger";
  const categoryClass =
    categoryColors[nodeDefinition.category as keyof typeof categoryColors] ||
    categoryColors.default;
  const selectedClass = selected ? "ring-2 ring-blue-500" : "";

  return (
    <div
      className={`px-4 py-2 shadow-md rounded-md border-2 ${categoryClass} ${selectedClass} min-w-32`}
    >
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium">{nodeDefinition.icon}</span>
        <div className="font-bold text-sm">{nodeDefinition.title}</div>
      </div>
      <div className="text-xs text-gray-600 mt-1">{data.label}</div>

      {/* Input handle - trigger nodes don't have input handles since they start the workflow */}
      {!isTrigger && <Handle type="target" position={Position.Left} />}

      {/* Output handles */}
      {isIf ? (
        // Two named handles for if nodes (true/false)
        <div className="absolute right-0 top-0 h-full flex flex-col justify-around">
          <Handle
            type="source"
            position={Position.Right}
            id="true"
            style={{
              top: "30%",
              transform: "translateY(-50%)",
            }}
          />
          <Handle
            type="source"
            position={Position.Right}
            id="false"
            style={{
              top: "70%",
              transform: "translateY(-50%)",
            }}
          />
        </div>
      ) : isSwitch ? (
        // Multiple named handles for switch nodes
        <div className="absolute right-0 top-0 h-full flex flex-col justify-around">
          {data.config?.cases?.map((caseItem: any, index: number) => (
            <Handle
              key={caseItem.name}
              type="source"
              position={Position.Right}
              id={caseItem.name}
              style={{
                top: `${20 + (index * 60) / (data.config?.cases?.length || 1)}%`,
                transform: "translateY(-50%)",
              }}
            />
          )) || (
            <Handle
              type="source"
              position={Position.Right}
              id="default"
              style={{ top: "50%", transform: "translateY(-50%)" }}
            />
          )}
        </div>
      ) : (
        // Single handle for regular nodes
        <Handle type="source" position={Position.Right} />
      )}
    </div>
  );
}
