import { useCallback, useMemo } from "react";
import { DebugControls } from "./DebugControls";

import { useLoaderData, useSearchParams } from "react-router";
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
import { nodeTypes, type CustomNode } from "./nodes";
import { StepConfigurationModal, type StepConfigurationValues } from "./modals";
import "./nodes/nodes.css";
import "@xyflow/react/dist/style.css";

type LoaderData = {
  nodes: CustomNode[];
  edges: Edge[];
  configStep: any;
  configValues: StepConfigurationValues;
  configNodeId: string | null;
  isModalOpen: boolean;
};

export default function Canvas() {
  const {
    nodes: initialNodes,
    edges: initialEdges,
    configStep,
    configValues,
    configNodeId,
    isModalOpen,
  } = useLoaderData<LoaderData>();

  const [, setSearchParams] = useSearchParams();
  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

  const onConnect = useCallback(
    (params: Connection) => setEdges((eds) => addEdge(params, eds)),
    [setEdges],
  );

  // URL-based modal state management
  const handleNodeDoubleClick = useCallback(
    (nodeId: string) => {
      setSearchParams((prev) => {
        prev.set("configure", nodeId);
        return prev;
      });
    },
    [setSearchParams],
  );

  const handleModalClose = useCallback(() => {
    setSearchParams((prev) => {
      prev.delete("configure");
      // Remove all config_ parameters
      Array.from(prev.keys())
        .filter((key) => key.startsWith("config_"))
        .forEach((key) => prev.delete(key));
      return prev;
    });
  }, [setSearchParams]);

  const handleConfigSave = useCallback(
    (values: StepConfigurationValues) => {
      if (!configNodeId) return;

      // Update the node's config data in local state
      setNodes((nodes) =>
        nodes.map((node) =>
          node.id === configNodeId
            ? { ...node, data: { ...node.data, config: values } }
            : node,
        ),
      );

      // save to server here?
      // await saveNodeConfiguration(configNodeId, values);

      // Close modal
      handleModalClose();
    },
    [configNodeId, setNodes, handleModalClose],
  );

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
        <DebugControls />
        <Controls />
        <MiniMap />
        <Background variant={BackgroundVariant.Dots} gap={20} size={1} />
      </ReactFlow>

      {/* Configuration Modal - now driven by URL state */}
      <StepConfigurationModal
        isOpen={isModalOpen}
        onClose={handleModalClose}
        step={configStep}
        initialValues={configValues}
        onSave={handleConfigSave}
      />
    </div>
  );
}
