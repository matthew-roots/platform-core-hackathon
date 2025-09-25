import React, { useCallback, useState } from 'react';
import { useMachine } from '@xstate/react';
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
} from '@xyflow/react';
import { Trash02 } from '@untitledui/icons';

import { workflowMachine } from '../machines/workflowMachine';
import { Canvas } from './Canvas';
import { StepsLibrary } from './StepsLibrary';
import { ConfigurationModal } from './ConfigurationModal';
import { VariablesPanel } from './VariablesPanel';
import { Navigation } from './Navigation';
import { WorkflowExecutionControls } from './WorkflowExecutionControls';
import { WorkflowRunsModal } from './WorkflowRunsModal';
import { serialize } from '../lib/workflow-transformer';
import type { NodeData } from '../lib/workflow-transformer';

export function WorkflowEditor() {
  const [state, send] = useMachine(workflowMachine);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isStepsLibraryOpen, setIsStepsLibraryOpen] = useState(false);
  const [isVariablesPanelOpen, setIsVariablesPanelOpen] = useState(false);
  const [isRunsModalOpen, setIsRunsModalOpen] = useState(false);
  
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
      send({ type: 'EDGES.UPDATE', edges: newEdge });
    },
    [edges, send]
  );

  const handleNodesChange: OnNodesChange<Node<NodeData>> = useCallback(
    (changes) => {
      // Let ReactFlow handle all changes for real-time feedback
      onNodesChange(changes);
      
      // Only sync position changes to XState when dragging stops
      const positionChanges = changes.filter(
        (change) => change.type === 'position' && change.dragging === false
      );
      
      if (positionChanges.length > 0) {
        // Update XState with final positions
        const updatedNodes = nodes.map(node => {
          const posChange = positionChanges.find(change => 
            change.type === 'position' && change.id === node.id
          );
          if (posChange && posChange.type === 'position') {
            return { ...node, position: posChange.position || node.position };
          }
          return node;
        });
        
        send({ type: 'NODES.UPDATE', nodes: updatedNodes });
      }
    },
    [nodes, onNodesChange, send]
  );

  const handleEdgesChange: OnEdgesChange = useCallback(
    (changes) => {
      // Let ReactFlow handle all changes for real-time feedback
      onEdgesChange(changes);
      
      // Sync changes to XState
      const updatedEdges = changes.reduce((acc, change) => {
        if (change.type === 'remove') {
          return acc.filter(edge => edge.id !== change.id);
        }
        return acc;
      }, edges);
      
      send({ type: 'EDGES.UPDATE', edges: updatedEdges });
    },
    [edges, onEdgesChange, send]
  );

  const handleAddNode = useCallback((nodeType: string) => {
    send({ type: 'NODE.ADD', nodeType });
  }, [send]);

  const handleNodeClick = useCallback((event: React.MouseEvent, node: Node<NodeData>) => {
    send({ type: 'NODE.SELECT', nodeId: node.id });
    // Only select the node on single click, don't open modal
  }, [send]);

  const handleNodeDoubleClick = useCallback((event: React.MouseEvent, node: Node<NodeData>) => {
    send({ type: 'NODE.SELECT', nodeId: node.id });
    setIsModalOpen(true);
  }, [send]);

  const handlePaneClick = useCallback(() => {
    send({ type: 'NODE.DESELECT' });
    // Don't open modal when clicking on empty space
  }, [send]);

  const handleSaveNodeConfig = useCallback((config: any) => {
    if (state.context.selectedNodeId) {
      send({
        type: 'CONFIG.SAVE',
        nodeId: state.context.selectedNodeId,
        config
      });
    }
    setIsModalOpen(false);
  }, [state.context.selectedNodeId, send]);

  const handleSaveGlobalSettings = useCallback((settings: any) => {
    send({ type: 'GLOBAL_SETTINGS.SAVE', settings });
    setIsModalOpen(false);
  }, [send]);

  const handleUpdateNodeConfig = useCallback((nodeId: string, config: any) => {
    send({ type: 'CONFIG.UPDATE', nodeId, config });
  }, [send]);

  const handleCloseModal = useCallback(() => {
    setIsModalOpen(false);
  }, []);

  const toggleStepsLibrary = useCallback(() => {
    setIsStepsLibraryOpen(prev => !prev);
  }, []);

  const toggleVariablesPanel = useCallback(() => {
    setIsVariablesPanelOpen(prev => !prev);
  }, []);

  const handleClearCanvas = useCallback(() => {
    if (window.confirm('Are you sure you want to clear the entire canvas? This action cannot be undone.')) {
      send({ type: 'CANVAS.CLEAR' });
    }
  }, [send]);

  const handleViewRuns = useCallback(() => {
    setIsRunsModalOpen(true);
  }, []);

  const handleRunWorkflow = useCallback(() => {
    // TODO: Implement workflow execution
    const dsl = serialize(state.context);
    console.log('Running workflow:', dsl);
  }, [state.context]);

  const handleCloseRunsModal = useCallback(() => {
    setIsRunsModalOpen(false);
  }, []);

  const handleRefreshRuns = useCallback(() => {
    // TODO: Implement refresh functionality with API call
    console.log('Refreshing workflow runs...');
  }, []);

  // Get selected node data
  const selectedNodeData = state.context.selectedNodeId
    ? state.context.nodes.find(n => n.id === state.context.selectedNodeId)?.data || null
    : null;

  return (
    <div className="h-screen flex relative">
      {/* Navigation Sidebar */}
      <Navigation 
        onToggleStepsLibrary={toggleStepsLibrary}
        onToggleVariablesPanel={toggleVariablesPanel}
        isStepsLibraryOpen={isStepsLibraryOpen}
        isVariablesPanelOpen={isVariablesPanelOpen}
      />
      
      {/* Steps Library Sidebar */}
      {isStepsLibraryOpen && (
        <StepsLibrary 
          onAddNode={handleAddNode} 
          isOpen={isStepsLibraryOpen}
          onToggle={toggleStepsLibrary}
        />
      )}
      
      {/* Main Canvas Area */}
      <div className="flex-1 relative">
        {/* Canvas Toolbar */}
        <div className="absolute top-4 right-4 z-10 flex gap-2">
          <button
            onClick={handleClearCanvas}
            className="p-2 bg-gray-200 hover:bg-red-100 text-gray-600 hover:text-red-600 rounded shadow-sm transition-colors opacity-60 hover:opacity-100"
            title="Clear Canvas"
          >
            <Trash02 className="h-3 w-3" />
          </button>
          
          <WorkflowExecutionControls
            onViewRuns={handleViewRuns}
            onRunWorkflow={handleRunWorkflow}
          />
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
        
        {/* Variables Panel */}
        {isVariablesPanelOpen && (
          <VariablesPanel 
            flowId="test-workflow"
            environmentId="dev"
            onClose={() => setIsVariablesPanelOpen(false)}
          />
        )}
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

      {/* Workflow Runs Modal */}
      <WorkflowRunsModal
        isOpen={isRunsModalOpen}
        onClose={handleCloseRunsModal}
        flowId="test-workflow"
        executions={[
          // Mock data for now - will be replaced with actual API call
          {
            id: '1',
            status: 'failed',
            startedAt: '2025-09-19T09:21:52.000Z',
            error: 'Processing failed at Outlook Trigger: API timeout occurred during...'
          },
          {
            id: '2',
            status: 'failed', 
            startedAt: '2025-09-19T08:50:20.000Z',
            error: 'Processing failed at Human-in-the-Loop Review: Data validation error...'
          },
          {
            id: '3',
            status: 'success',
            startedAt: '2024-01-15T14:30:22.000Z'
          }
        ]}
        onRefresh={handleRefreshRuns}
      />
    </div>
  );
}
