import { useCallback, useMemo, useState } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  addEdge,
  BackgroundVariant,
  type Connection,
  type Edge,
} from "@xyflow/react";
import { nodeTypes, createNodeData, type CustomNode } from "./nodes";
import {
  StepConfigurationModal,
  getStepByNodeType,
  type StepConfigurationValues,
} from "./modals";
import "./nodes/nodes.css";
import "@xyflow/react/dist/style.css";

const initialNodes: CustomNode[] = [
  {
    id: "1",
    type: "trigger",
    position: { x: 100, y: 100 },
    data: createNodeData("trigger", "Outlook Trigger"),
  },
  {
    id: "2",
    type: "igpt",
    position: { x: 400, y: 100 },
    data: createNodeData("igpt", "IGPT: Data Extraction", { isDraft: true }),
  },
  {
    id: "3",
    type: "human",
    position: { x: 700, y: 100 },
    data: createNodeData("human", "Human Review"),
  },
  {
    id: "4",
    type: "http",
    position: { x: 1000, y: 100 },
    data: createNodeData("http", "HTTP: Submit Claim"),
  },
];

const initialEdges: Edge[] = [
  {
    id: "e1-2",
    source: "1",
    target: "2",
    animated: true,
  },
  {
    id: "e2-3",
    source: "2",
    target: "3",
    animated: true,
  },
  {
    id: "e3-4",
    source: "3",
    target: "4",
    animated: true,
  },
];

export default function CanvasDemo() {
  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const onConnect = useCallback(
    (params: Connection) => setEdges((eds) => addEdge(params, eds)),
    [setEdges],
  );

  const handleNodeDoubleClick = useCallback((nodeId: string) => {
    setSelectedNodeId(nodeId);
    setIsModalOpen(true);
  }, []);

  const handleModalClose = useCallback(() => {
    setIsModalOpen(false);
    setSelectedNodeId(null);
  }, []);

  const handleConfigSave = useCallback(
    (values: StepConfigurationValues) => {
      if (!selectedNodeId) return;

      // Update the node's config data
      setNodes((nodes) =>
        nodes.map((node) =>
          node.id === selectedNodeId
            ? { ...node, data: { ...node.data, config: values } }
            : node,
        ),
      );
    },
    [selectedNodeId, setNodes],
  );

  // Get the selected node and its step configuration
  const selectedNode = selectedNodeId
    ? nodes.find((n) => n.id === selectedNodeId)
    : null;
  const stepConfig = selectedNode
    ? getStepByNodeType(selectedNode.data.type)
    : null;

  // Create enhanced nodeTypes with double-click handlers
  const enhancedNodeTypes = useMemo(() => {
    return Object.fromEntries(
      Object.entries(nodeTypes).map(([key, Component]) => [
        key,
        (props: any) => (
          <Component
            {...props}
            onDoubleClick={() => handleNodeDoubleClick(props.id)}
          />
        ),
      ]),
    );
  }, []);

  return (
    <div className="w-full h-screen">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        nodeTypes={enhancedNodeTypes}
        fitView
        className="bg-gray-50"
      >
        <Controls />
        <MiniMap />
        <Background variant={BackgroundVariant.Dots} gap={20} size={1} />
      </ReactFlow>

      {/* Configuration Modal */}
      <StepConfigurationModal
        isOpen={isModalOpen}
        onClose={handleModalClose}
        step={stepConfig}
        initialValues={
          (selectedNode?.data.config as StepConfigurationValues) || {}
        }
        onSave={handleConfigSave}
      />
    </div>
  );
}
