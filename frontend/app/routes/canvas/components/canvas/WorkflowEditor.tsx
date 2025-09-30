import React, { useCallback, useState } from "react";
import { Trash02 } from "@untitledui/icons";
import type { Node } from "@xyflow/react";

import { Canvas } from "./Canvas";
import { StepsLibrary } from "../sidepanel/StepsLibrary";
import { ConfigurationModal } from "../configuration/ConfigurationModal";
import { VariablesPanel } from "../sidepanel/VariablesPanel";
import { Navigation } from "../sidepanel/Navigation";
import { WorkflowExecutionControls } from "./WorkflowExecutionControls";
import { WorkflowRunsModal } from "./WorkflowRunsModal";
import { useWorkflowState, useWorkflowExecution, useUIState } from "../../hooks";
import type { NodeData } from "../../lib/workflow-transformer";

export function WorkflowEditor() {
  const workflowState = useWorkflowState();
  const workflowExecution = useWorkflowExecution();
  const uiState = useUIState();
  
  const [isVariablesPanelOpen, setIsVariablesPanelOpen] = useState(false);
  const [isRunsModalOpen, setIsRunsModalOpen] = useState(false);

  // Derived handlers that combine hook logic with local state
  const handleNodeClick = useCallback(
    (event: React.MouseEvent, node: Node<NodeData>) => {
      workflowState.handleNodeSelect(node.id);
    },
    [workflowState.handleNodeSelect],
  );

  const handleNodeDoubleClick = useCallback(
    (event: React.MouseEvent, node: Node<NodeData>) => {
      workflowState.handleNodeSelect(node.id);
      uiState.openConfigurationModal(node);
    },
    [workflowState.handleNodeSelect, uiState.openConfigurationModal],
  );

  const handlePaneClick = useCallback(() => {
    workflowState.handleNodeDeselect();
  }, [workflowState.handleNodeDeselect]);

  const handleSaveNodeConfig = useCallback(
    (config: any) => {
      if (workflowState.state.context.selectedNodeId) {
        workflowState.handleSaveNodeConfig(workflowState.state.context.selectedNodeId, config);
      }
      uiState.closeConfigurationModal();
    },
    [workflowState.state.context.selectedNodeId, workflowState.handleSaveNodeConfig, uiState.closeConfigurationModal],
  );

  const toggleVariablesPanel = useCallback(() => {
    setIsVariablesPanelOpen((prev) => !prev);
  }, []);

  const handleViewRuns = useCallback(() => {
    setIsRunsModalOpen(true);
  }, []);

  const handleCloseRunsModal = useCallback(() => {
    setIsRunsModalOpen(false);
  }, []);

  const workflowContext = workflowState.state.context;

  const selectedNodeData = workflowState.getSelectedNodeData();

  return (
    <div className="h-screen flex relative">
      {/* Navigation Sidebar */}
      <Navigation
        onToggleStepsLibrary={uiState.toggleStepsLibrary}
        onToggleVariablesPanel={toggleVariablesPanel}
        isStepsLibraryOpen={uiState.isStepsLibraryOpen}
        isVariablesPanelOpen={isVariablesPanelOpen}
      />

      {/* Steps Library Sidebar */}
      {uiState.isStepsLibraryOpen && (
        <StepsLibrary
          onAddNode={workflowState.handleAddNode}
          isOpen={uiState.isStepsLibraryOpen}
          onToggle={uiState.toggleStepsLibrary}
        />
      )}

      {/* Main Canvas Area */}
      <div className="flex-1 relative">
        {/* Canvas Toolbar */}
        <div className="absolute top-4 right-4 z-10 flex gap-2">
          <button
            onClick={workflowState.handleClearCanvas}
            className="p-2 bg-gray-200 hover:bg-red-100 text-gray-600 hover:text-red-600 rounded shadow-sm transition-colors opacity-60 hover:opacity-100"
            title="Clear Canvas"
          >
            <Trash02 className="h-3 w-3" />
          </button>

          <WorkflowExecutionControls
            onViewRuns={handleViewRuns}
            onRunWorkflow={() => workflowExecution.handleRunWorkflow(workflowContext)}
            onSaveFlow={() => workflowExecution.handleSaveFlow(workflowContext)}
            isRunning={workflowExecution.executeWorkflowMutation.isPending}
            isSaving={workflowExecution.createFlowMutation.isPending}
          />
        </div>

        <Canvas
          nodes={workflowState.nodes}
          edges={workflowState.edges}
          onNodesChange={workflowState.handleNodesChange}
          onEdgesChange={workflowState.handleEdgesChange}
          onConnect={workflowState.onConnect}
          onNodeClick={handleNodeClick}
          onNodeDoubleClick={handleNodeDoubleClick}
          onPaneClick={handlePaneClick}
        />

        {/* Variables Panel */}
        {isVariablesPanelOpen && (
          <VariablesPanel
            onClose={() => setIsVariablesPanelOpen(false)}
            onConfigurationCreated={(configId) =>
              workflowExecution.setCurrentConfigurationId(configId)
            }
          />
        )}
      </div>

      {/* Configuration Modal */}
      <ConfigurationModal
        isOpen={uiState.isConfigurationModalOpen}
        onClose={uiState.closeConfigurationModal}
        selectedNodeData={selectedNodeData}
        selectedNodeId={workflowState.state.context.selectedNodeId}
        allNodes={workflowState.nodes}
        allEdges={workflowState.edges}
        onSaveNodeConfig={handleSaveNodeConfig}
        onUpdateNodeConfig={workflowState.handleUpdateNodeConfig}
      />

      {/* Workflow Runs Modal */}
      <WorkflowRunsModal
        isOpen={isRunsModalOpen}
        onClose={handleCloseRunsModal}
        flowId="test-workflow"
        executions={[
          // Mock data for now - will be replaced with actual API call
          {
            id: "1",
            status: "failed",
            startedAt: "2025-09-19T09:21:52.000Z",
            error:
              "Processing failed at Outlook Trigger: API timeout occurred during...",
          },
          {
            id: "2",
            status: "failed",
            startedAt: "2025-09-19T08:50:20.000Z",
            error:
              "Processing failed at Human-in-the-Loop Review: Data validation error...",
          },
          {
            id: "3",
            status: "success",
            startedAt: "2024-01-15T14:30:22.000Z",
          },
        ]}
        onRefresh={workflowExecution.handleRefreshRuns}
      />
    </div>
  );
}
