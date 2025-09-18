import { useCallback, useMemo, useState, useEffect } from "react";
import { useActor } from "@xstate/react";
import { dslMachine } from "../store/tasksStore";
import { DebugControls } from "./DebugControls";
import { Sidepanel } from "./Sidepanel";
import { useActionData } from "react-router";
import {
  ReactFlow,
  Background,
  Controls,
  // MiniMap,
  BackgroundVariant,
  type Connection,
  type OnNodesChange,
  type OnEdgesChange,
} from "@xyflow/react";
import { nodeTypes, type CustomNode, createNodeData } from "./nodes";
import {
  StepConfigurationModal,
  getStepByNodeType,
  type StepConfigurationValues,
} from "./modals";
import { mockDSL } from "../utils/mockData";
import { NodeType, type NodeTemplate } from "../types";
import "./nodes/nodes.css";
import "@xyflow/react/dist/style.css";
import MetaAgent from "./meta-agent";

type ActionData = {
  success: boolean;
  nodeId?: string;
  configData?: Record<string, any>;
};

export default function Canvas() {
  const actionData = useActionData<ActionData>();
  const [state, send] = useActor(dslMachine);
  const { nodes, edges } = state.context;

  useEffect(() => {
    if (state.matches("empty")) {
      send({ type: "INITIALIZE_FROM_DSL", dsl: mockDSL.do });
    }
  }, [send, state]);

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
      send({
        type: "UPDATE_NODE_PARAMS",
        nodeId: actionData.nodeId,
        params: actionData.configData,
      });
      setModalState({ isOpen: false, nodeId: null });
    }
  }, [actionData, send]);

  const onNodesChange: OnNodesChange = useCallback(
    (changes) => send({ type: "NODES_CHANGED", changes }),
    [send],
  );

  const onEdgesChange: OnEdgesChange = useCallback(
    (changes) => send({ type: "EDGES_CHANGED", changes }),
    [send],
  );

  const onConnect = useCallback(
    (connection: Connection) => send({ type: "CONNECTION_MADE", connection }),
    [send],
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
        type: template.type,
        position: {
          x: Math.random() * 400 + 200,
          y: Math.random() * 200 + 100,
        },
        data: createNodeData(template.type as NodeType, template.title, {
          id: newNodeId,
        }),
      };
      send({ type: "ADD_NODE", node: newNode });
    },
    [send],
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
    const nodeParams =
      (currentNode.data.parameters as Record<string, any>) || {};
    const values: StepConfigurationValues = {};
    currentStep.inputs.forEach((input) => {
      values[input.fieldName] =
        nodeParams[input.fieldName] ?? input.defaultValue ?? "";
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
    <div className="w-full h-full relative overflow-hidden">
      {/* Canvas - full area */}
      <div className="w-full h-full overflow-hidden">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          nodeTypes={enhancedNodeTypes}
          fitView
          className="bg-gray-50 w-full h-full"
        >
          <DebugControls />
          <Controls
            className="border-2 border-gray-200 rounded-lg bg-white shadow-lg"
            style={{
              right: "20px",
              top: "20px",
              left: "auto",
              bottom: "auto",
              overflow: "visible",
              boxSizing: "content-box",
              padding: "2px",
            }}
          />
          <MiniMap
            className="border-2 border-gray-200 rounded-lg bg-white shadow-lg"
            style={{
              right: "20px",
              bottom: "20px",
              left: "auto",
              overflow: "visible",
              boxSizing: "content-box",
              padding: "2px",
            }}
          />
          <Background variant={BackgroundVariant.Dots} gap={20} size={1} />
        </ReactFlow>
      </div>

      {/* Sidebar overlays on top */}
      <Sidepanel
        isOpen={sidepanelOpen}
        onToggle={handleSidepanelToggle}
        onNodeAdd={handleNodeAdd}
      />

      {/* Modal */}
      <StepConfigurationModal
        isOpen={modalState.isOpen}
        onClose={handleModalClose}
        step={currentStep}
        initialValues={initialValues}
        nodeId={modalState.nodeId}
        currentNode={currentNode}
      />
      <MetaAgent />
    </div>
  );
}
