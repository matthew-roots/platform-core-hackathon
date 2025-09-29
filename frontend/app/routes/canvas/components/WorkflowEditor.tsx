import React, { useCallback, useState } from "react";
import { useMachine } from "@xstate/react";
import {
  useNodesState,
  useEdgesState,
  addEdge,
  type Connection,
  type Edge,
  type Node,
  type OnConnect,
  type OnNodesChange,
  type OnEdgesChange,
} from "@xyflow/react";
import { Trash02 } from "@untitledui/icons";

import { workflowMachine } from "../machines/workflowMachine";
import { Canvas } from "./Canvas";
import { StepsLibrary } from "./StepsLibrary";
import { ConfigurationModal } from "./ConfigurationModal";
import { DebugControls } from "./DebugControls";
import { serialize } from "../lib/workflow-transformer";
import type { NodeData } from "../lib/workflow-transformer";
import MetaAgent from "./meta-agent";

export function WorkflowEditor() {
  const [state, send] = useMachine(workflowMachine);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isStepsLibraryOpen, setIsStepsLibraryOpen] = useState(true);

  // ReactFlow state management
  const [nodes, setNodes, onNodesChange] = useNodesState(state.context.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(state.context.edges);

  // Sync ReactFlow state with XState
  React.useEffect(() => {
    setNodes(state.context.nodes);
    setEdges(state.context.edges);
  }, [state.context.nodes, state.context.edges, setNodes, setEdges]);

  const onConnect: OnConnect = useCallback(
    (params: Connection) => {
      const newEdge = addEdge(params, edges);
      send({ type: "EDGES.UPDATE", edges: newEdge });
    },
    [edges, send],
  );

  const handleNodesChange: OnNodesChange<Node<NodeData>> = useCallback(
    (changes) => {
      // Let ReactFlow handle all changes for real-time feedback
      onNodesChange(changes);

      // Only sync position changes to XState when dragging stops
      const positionChanges = changes.filter(
        (change) => change.type === "position" && change.dragging === false,
      );

      if (positionChanges.length > 0) {
        // Update XState with final positions
        const updatedNodes = nodes.map((node) => {
          const posChange = positionChanges.find(
            (change) => change.type === "position" && change.id === node.id,
          );
          if (posChange && posChange.type === "position") {
            return { ...node, position: posChange.position || node.position };
          }
          return node;
        });

        send({ type: "NODES.UPDATE", nodes: updatedNodes });
      }
    },
    [nodes, onNodesChange, send],
  );

  const handleEdgesChange: OnEdgesChange = useCallback(
    (changes) => {
      // Let ReactFlow handle all changes for real-time feedback
      onEdgesChange(changes);

      // Sync changes to XState
      const updatedEdges = changes.reduce((acc, change) => {
        if (change.type === "remove") {
          return acc.filter((edge) => edge.id !== change.id);
        }
        return acc;
      }, edges);

      send({ type: "EDGES.UPDATE", edges: updatedEdges });
    },
    [edges, onEdgesChange, send],
  );

  const handleAddNode = useCallback(
    (nodeType: string) => {
      send({ type: "NODE.ADD", nodeType });
    },
    [send],
  );

  const handleNodeClick = useCallback(
    (event: React.MouseEvent, node: Node<NodeData>) => {
      send({ type: "NODE.SELECT", nodeId: node.id });
      // Only select the node on single click, don't open modal
    },
    [send],
  );

  const handleNodeDoubleClick = useCallback(
    (event: React.MouseEvent, node: Node<NodeData>) => {
      send({ type: "NODE.SELECT", nodeId: node.id });
      setIsModalOpen(true);
    },
    [send],
  );

  const handlePaneClick = useCallback(() => {
    send({ type: "NODE.DESELECT" });
    // Don't open modal when clicking on empty space
  }, [send]);

  const handleSaveNodeConfig = useCallback(
    (config: any) => {
      if (state.context.selectedNodeId) {
        send({
          type: "CONFIG.SAVE",
          nodeId: state.context.selectedNodeId,
          config,
        });
      }
      setIsModalOpen(false);
    },
    [state.context.selectedNodeId, send],
  );

  const handleSaveGlobalSettings = useCallback(
    (settings: any) => {
      send({ type: "GLOBAL_SETTINGS.SAVE", settings });
      setIsModalOpen(false);
    },
    [send],
  );

  const handleUpdateNodeConfig = useCallback(
    (nodeId: string, config: any) => {
      send({ type: "CONFIG.UPDATE", nodeId, config });
    },
    [send],
  );

  const handleCloseModal = useCallback(() => {
    setIsModalOpen(false);
  }, []);

  const toggleStepsLibrary = useCallback(() => {
    setIsStepsLibraryOpen((prev) => !prev);
  }, []);

  const handleClearCanvas = useCallback(() => {
    if (
      window.confirm(
        "Are you sure you want to clear the entire canvas? This action cannot be undone.",
      )
    ) {
      send({ type: "CANVAS.CLEAR" });
    }
  }, [send]);

  const handleSaveWorkflow = useCallback(() => {
    const dsl = serialize(state.context);

    // Create and download JSON file
    const blob = new Blob([JSON.stringify(dsl, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${dsl.document.name || "workflow"}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    // Also log to console for debugging
    console.log("Workflow DSL:", dsl);
  }, [state.context]);

  // Get selected node data
  const selectedNodeData = state.context.selectedNodeId
    ? state.context.nodes.find((n) => n.id === state.context.selectedNodeId)
        ?.data || null
    : null;

  return (
    <div className="h-screen flex relative">
      {/* Steps Library Sidebar */}
      <StepsLibrary
        onAddNode={handleAddNode}
        isOpen={isStepsLibraryOpen}
        onToggle={toggleStepsLibrary}
      />

      {/* Main Canvas Area */}
      <div
        className="flex-1 relative transition-all duration-300"
        style={{
          marginLeft: isStepsLibraryOpen ? "0" : "4rem",
        }}
      >
        {/* Canvas Toolbar */}
        <div className="absolute top-4 right-4 z-10 flex gap-2">
          <button
            onClick={handleClearCanvas}
            className="flex items-center gap-2 px-3 py-2 bg-red-600 hover:bg-red-700 text-white rounded-md shadow-md transition-colors"
            title="Clear Canvas"
          >
            <Trash02 className="h-4 w-4" />
            Clear Canvas
          </button>

          <button
            onClick={handleSaveWorkflow}
            className="flex items-center gap-2 px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md shadow-md transition-colors"
            title="Save Workflow"
          >
            Save Workflow
          </button>
        </div>

        <Canvas
          nodes={nodes}
          edges={edges}
          onNodesChange={handleNodesChange}
          onEdgesChange={handleEdgesChange}
          onConnect={onConnect}
          onNodeClick={handleNodeClick}
          onNodeDoubleClick={handleNodeDoubleClick}
          onPaneClick={handlePaneClick}
        />

        {/* Debug Controls */}
        <DebugControls />
      </div>

      {/* Configuration Modal */}
      <ConfigurationModal
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        selectedNodeData={selectedNodeData}
        selectedNodeId={state.context.selectedNodeId}
        globalSettings={state.context.globalSettings}
        allNodes={nodes}
        allEdges={edges}
        onSaveNodeConfig={handleSaveNodeConfig}
        onSaveGlobalSettings={handleSaveGlobalSettings}
        onUpdateNodeConfig={handleUpdateNodeConfig}
      />
      <MetaAgent />
    </div>
  );
}
