/**
 * Enhanced Workflow Editor with Global State Integration
 * Integrates the existing Canvas component with the global xState event bus
 * Preserves all existing UI and functionality while adding new capabilities
 */

import React, { useCallback, useState, useEffect } from "react";
import {
  useNodesState,
  useEdgesState,
  addEdge,
  type Connection,
  type Node,
  type OnConnect,
  type OnNodesChange,
  type OnEdgesChange,
} from "@xyflow/react";
import { Trash02 } from "@untitledui/icons";

// Global state imports
import {
  useCanvasState,
  useGlobalState,
} from "../../../lib/state/GlobalStateProvider";

// Existing component imports
import { Canvas } from "./Canvas";
import { StepsLibrary } from "./StepsLibrary";
import { ConfigurationModal } from "./ConfigurationModal";
import { DebugControls } from "./DebugControls";
import { EnhancedMetaAgent } from "./EnhancedMetaAgent";
import { serialize } from "../lib/workflow-transformer";
import type { NodeData } from "../lib/workflow-transformer";

export function EnhancedWorkflowEditor() {
  // Global state integration
  const { send: globalSend } = useGlobalState();
  const canvasState = useCanvasState();

  // Local UI state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isStepsLibraryOpen, setIsStepsLibraryOpen] = useState(true);

  // ReactFlow state management - synchronized with global state
  const [nodes, setNodes, onNodesChange] = useNodesState(canvasState.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(canvasState.edges);

  // Sync ReactFlow state with global state
  useEffect(() => {
    setNodes(canvasState.nodes);
    setEdges(canvasState.edges);
  }, [canvasState.nodes, canvasState.edges, setNodes, setEdges]);

  const onConnect: OnConnect = useCallback(
    (params: Connection) => {
      const newEdge = addEdge(params, edges);
      globalSend({ type: "CANVAS.EDGES.UPDATE", edges: newEdge });
    },
    [edges, globalSend],
  );

  const handleNodesChange: OnNodesChange<Node<NodeData>> = useCallback(
    (changes) => {
      // Let ReactFlow handle all changes for real-time feedback
      onNodesChange(changes);

      // Only sync position changes to global state when dragging stops
      const positionChanges = changes.filter(
        (change) => change.type === "position" && change.dragging === false,
      );

      if (positionChanges.length > 0) {
        // Update global state with final positions
        const updatedNodes = nodes.map((node) => {
          const posChange = positionChanges.find(
            (change) => change.type === "position" && change.id === node.id,
          );
          if (posChange && posChange.type === "position") {
            return { ...node, position: posChange.position || node.position };
          }
          return node;
        });

        globalSend({ type: "CANVAS.NODES.UPDATE", nodes: updatedNodes });
      }
    },
    [nodes, onNodesChange, globalSend],
  );

  const handleEdgesChange: OnEdgesChange = useCallback(
    (changes) => {
      // Let ReactFlow handle all changes for real-time feedback
      onEdgesChange(changes);

      // Sync changes to global state
      const updatedEdges = changes.reduce((acc, change) => {
        if (change.type === "remove") {
          return acc.filter((edge) => edge.id !== change.id);
        }
        return acc;
      }, edges);

      globalSend({ type: "CANVAS.EDGES.UPDATE", edges: updatedEdges });
    },
    [edges, onEdgesChange, globalSend],
  );

  const handleAddNode = useCallback(
    (nodeType: string) => {
      globalSend({ type: "CANVAS.NODE.ADD", nodeType });
    },
    [globalSend],
  );

  const handleNodeClick = useCallback(
    (event: React.MouseEvent, node: Node<NodeData>) => {
      globalSend({ type: "CANVAS.NODE.SELECT", nodeIds: [node.id] });
      // Only select the node on single click, don't open modal
    },
    [globalSend],
  );

  const handleNodeDoubleClick = useCallback(
    (event: React.MouseEvent, node: Node<NodeData>) => {
      globalSend({ type: "CANVAS.NODE.SELECT", nodeIds: [node.id] });
      setIsModalOpen(true);
    },
    [globalSend],
  );

  const handlePaneClick = useCallback(() => {
    globalSend({ type: "CANVAS.NODE.DESELECT" });
    // Don't open modal when clicking on empty space
  }, [globalSend]);

  const handleSaveNodeConfig = useCallback(
    (config: any) => {
      if (canvasState.selectedNodeIds.length > 0) {
        const selectedNodeId = canvasState.selectedNodeIds[0];
        globalSend({
          type: "CANVAS.NODE.UPDATE",
          nodeId: selectedNodeId,
          data: config,
        });
      }
      setIsModalOpen(false);
    },
    [canvasState.selectedNodeIds, globalSend],
  );

  const handleSaveGlobalSettings = useCallback((settings: any) => {
    // For now, we'll store global settings in a way that's compatible with the global state
    // This might need to be handled differently depending on how global settings are stored
    console.log("Global settings saved:", settings);
    setIsModalOpen(false);
  }, []);

  const handleUpdateNodeConfig = useCallback(
    (nodeId: string, config: any) => {
      globalSend({ type: "CANVAS.NODE.UPDATE", nodeId, data: config });
    },
    [globalSend],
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
      globalSend({ type: "CANVAS.CLEAR" });
    }
  }, [globalSend]);

  const handleSaveWorkflow = useCallback(() => {
    // Create a compatible WorkflowContext from the canvasState
    const workflowContext = {
      nodes: canvasState.nodes,
      edges: canvasState.edges,
      latestNodeId:
        canvasState.nodes.length > 0
          ? canvasState.nodes[canvasState.nodes.length - 1].id
          : null,
      selectedNodeId:
        canvasState.selectedNodeIds.length > 0
          ? canvasState.selectedNodeIds[0]
          : null,
      globalSettings: {
        name: "workflow",
        version: "1.0.0",
        namespace: "default",
        output: {},
      },
    };

    const dsl = serialize(workflowContext);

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
  }, [canvasState]);

  // Get selected node data
  const selectedNodeData =
    canvasState.selectedNodeIds.length > 0
      ? canvasState.nodes.find((n) => n.id === canvasState.selectedNodeIds[0])
          ?.data || null
      : null;

  const selectedNodeId =
    canvasState.selectedNodeIds.length > 0
      ? canvasState.selectedNodeIds[0]
      : null;

  return (
    <div className="h-full flex relative">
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
        selectedNodeId={selectedNodeId}
        globalSettings={{
          name: "workflow",
          version: "1.0.0",
          namespace: "default",
          output: {},
        }}
        allNodes={nodes}
        allEdges={edges}
        onSaveNodeConfig={handleSaveNodeConfig}
        onSaveGlobalSettings={handleSaveGlobalSettings}
        onUpdateNodeConfig={handleUpdateNodeConfig}
      />

      {/* Enhanced Meta Agent with Global State Integration */}
      <EnhancedMetaAgent />
    </div>
  );
}
