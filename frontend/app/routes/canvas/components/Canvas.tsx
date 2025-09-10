import { useCallback, useMemo, useState, useEffect } from "react";
import { DebugControls } from "./DebugControls";
import { Sidepanel } from "./Sidepanel";
import { useLoaderData, useActionData } from "react-router";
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
import { nodeTypes, type CustomNode, createNodeData } from "./nodes";
import {
  StepConfigurationModal,
  getStepByNodeType,
  type StepConfigurationValues,
} from "./modals";
import { type NodeTemplate } from "../utils/mockData";
import "./nodes/nodes.css";
import "@xyflow/react/dist/style.css";

type LoaderData = {
  nodes: CustomNode[];
  edges: Edge[];
};

type ActionData = {
  success: boolean;
  nodeId?: string;
  configData?: Record<string, any>;
};

export default function Canvas() {
  const { nodes: initialNodes, edges: initialEdges } =
    useLoaderData<LoaderData>();
  const actionData = useActionData<ActionData>();

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

  // Sidepanel state
  const [sidepanelOpen, setSidepanelOpen] = useState(false);

  // Local modal state
  const [modalState, setModalState] = useState<{
    isOpen: boolean;
    nodeId: string | null;
  }>({
    isOpen: false,
    nodeId: null,
  });

  // Handle action data (save config result)
  useEffect(() => {
    if (actionData?.success && actionData.nodeId && actionData.configData) {
      // Update the node's config data
      setNodes((nodes) =>
        nodes.map((node) =>
          node.id === actionData.nodeId
            ? { ...node, data: { ...node.data, config: actionData.configData } }
            : node,
        ),
      );

      // Close modal
      setModalState({ isOpen: false, nodeId: null });
    }
  }, [actionData, setNodes]);

  const onConnect = useCallback(
    (params: Connection) => setEdges((eds) => addEdge(params, eds)),
    [setEdges],
  );

  // Simple modal state management
  const handleNodeDoubleClick = useCallback((nodeId: string) => {
    setModalState({ isOpen: true, nodeId });
  }, []);

  const handleModalClose = useCallback(() => {
    setModalState({ isOpen: false, nodeId: null });
  }, []);

  // Sidepanel handlers
  const handleSidepanelToggle = useCallback(() => {
    setSidepanelOpen((prev) => !prev);
  }, []);

  const handleNodeAdd = useCallback(
    (template: NodeTemplate) => {
      const newNodeId = `${template.type}-${Date.now()}`;
      const newNode: CustomNode = {
        id: newNodeId,
        type: template.type as CustomNode["type"],
        position: {
          x: Math.random() * 400 + 100,
          y: Math.random() * 400 + 100,
        },
        data: createNodeData(
          template.type as CustomNode["data"]["type"],
          template.title,
          { id: newNodeId },
        ),
      };

      setNodes((nodes) => [...nodes, newNode]);
    },
    [setNodes],
  );

  // Get current node and step for modal
  const currentNode = modalState.nodeId
    ? nodes.find((n) => n.id === modalState.nodeId)
    : null;
  const currentStep = currentNode
    ? getStepByNodeType(currentNode.data.type)
    : null;

  // Get initial values from node config or step defaults
  const initialValues = useMemo(() => {
    if (!currentNode || !currentStep) return {};

    const values: StepConfigurationValues = {};
    currentStep.inputs.forEach((input) => {
      const existingValue = currentNode.data.config?.[input.fieldName];
      if (
        existingValue !== undefined &&
        existingValue !== null &&
        (typeof existingValue === "string" ||
          typeof existingValue === "number" ||
          typeof existingValue === "boolean")
      ) {
        values[input.fieldName] = existingValue;
      } else {
        values[input.fieldName] = input.defaultValue ?? "";
      }
    });
    return values;
  }, [currentNode, currentStep]);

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
  }, [handleNodeDoubleClick]);

  return (
    <div className="w-full h-screen relative">
      {/* Sidepanel */}
      <Sidepanel
        isOpen={sidepanelOpen}
        onToggle={handleSidepanelToggle}
        onNodeAdd={handleNodeAdd}
      />

      {/* Main Canvas */}
      <div
        className={`w-full h-full transition-all duration-300 ${
          sidepanelOpen ? "ml-80" : "ml-0"
        } ${!sidepanelOpen ? "pl-16" : ""}`}
      >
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
          <DebugControls />
          <Controls />
          <MiniMap />
          <Background variant={BackgroundVariant.Dots} gap={20} size={1} />
        </ReactFlow>
      </div>

      {/* Configuration Modal - now driven by local state */}
      <StepConfigurationModal
        isOpen={modalState.isOpen}
        onClose={handleModalClose}
        step={currentStep}
        initialValues={initialValues}
        nodeId={modalState.nodeId}
      />
    </div>
  );
}
