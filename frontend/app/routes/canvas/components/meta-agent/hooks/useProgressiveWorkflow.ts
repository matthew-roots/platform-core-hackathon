import { useState, useCallback, useRef } from 'react';
import { WorkflowSpecification } from '../lib/intelligence-stream-client';

export interface WorkflowChunk {
  type: 'workflow_chunk';
  phase: 'metadata' | 'skeleton' | 'states' | 'functions' | 'validation' | 'complete';
  component: string;
  data: any;
  partialSpec: Partial<WorkflowSpecification>;
  progress: number;
  isValid: boolean;
  timestamp: number;
}

interface ProgressiveWorkflowState {
  phase: 'idle' | 'metadata' | 'skeleton' | 'states' | 'functions' | 'validation' | 'complete';
  partialSpec: Partial<WorkflowSpecification> | null;
  renderableNodes: any[];
  renderableEdges: any[];
  visibleNodeIds: Set<string>;
  progress: number;
  errors: string[];
  isValid: boolean;
  hasMinimalData: boolean;
}

export interface UseProgressiveWorkflowReturn extends ProgressiveWorkflowState {
  processChunk: (chunk: WorkflowChunk) => void;
  getDisplayableWorkflow: () => WorkflowSpecification | null;
  reset: () => void;
  canRender: boolean;
}

export function useProgressiveWorkflow(): UseProgressiveWorkflowReturn {
  const [state, setState] = useState<ProgressiveWorkflowState>({
    phase: 'idle',
    partialSpec: null,
    renderableNodes: [],
    renderableEdges: [],
    visibleNodeIds: new Set(),
    progress: 0,
    errors: [],
    isValid: false,
    hasMinimalData: false
  });

  const processedChunks = useRef<Set<string>>(new Set());

  const processChunk = useCallback((chunk: WorkflowChunk) => {
    console.log('🔄 Processing workflow chunk:', chunk.phase, chunk.progress + '%');

    // Prevent duplicate processing
    const chunkKey = `${chunk.phase}-${chunk.component}-${chunk.timestamp}`;
    if (processedChunks.current.has(chunkKey)) {
      console.log('⚠️ Duplicate chunk ignored:', chunkKey);
      return;
    }
    processedChunks.current.add(chunkKey);

    setState(prev => {
      // Merge new chunk into partial spec
      const updatedPartialSpec = mergeWorkflowChunk(prev.partialSpec, chunk);

      // Convert to renderable format if we have enough data
      const { nodes, edges } = convertToRenderableFormat(updatedPartialSpec);

      // Determine if we have minimal data for rendering
      const hasMinimalData = !!(
        updatedPartialSpec?.id &&
        updatedPartialSpec?.name &&
        updatedPartialSpec?.states &&
        updatedPartialSpec.states.length > 0
      );

      // No need for progressive node tracking here - handled in WorkflowCanvas
      const visibleNodeIds = new Set(nodes.map(n => n.id));

      // Reset when complete
      if (chunk.phase === 'complete') {
        console.log('✅ Workflow generation complete, progress:', chunk.progress);
        // Keep existing visible nodes, don't force all visible
        return {
          phase: 'complete',
          partialSpec: updatedPartialSpec,
          renderableNodes: nodes,
          renderableEdges: edges,
          visibleNodeIds: prev.visibleNodeIds, // Keep current visibility
          progress: 100,
          isValid: true,
          hasMinimalData: hasMinimalData,
          errors: []
        };
      }

      return {
        ...prev,
        phase: chunk.phase,
        partialSpec: updatedPartialSpec,
        renderableNodes: nodes,
        renderableEdges: edges,
        visibleNodeIds,
        progress: chunk.progress,
        isValid: chunk.isValid,
        hasMinimalData,
        errors: chunk.isValid ? [] : [...prev.errors, `Validation error in ${chunk.phase}`]
      };
    });
  }, []);

  const getDisplayableWorkflow = useCallback((): WorkflowSpecification | null => {
    if (!state.partialSpec || !state.hasMinimalData) {
      return null;
    }

    // Return full workflow - progressive rendering happens in WorkflowCanvas
    return {
      id: state.partialSpec.id || 'temp-id',
      name: state.partialSpec.name || 'Untitled Workflow',
      description: state.partialSpec.description || '',
      version: state.partialSpec.version || '1.0.0',
      specVersion: state.partialSpec.specVersion || '0.8',
      start: state.partialSpec.start || (state.partialSpec.states?.[0]?.name) || 'start',
      states: state.partialSpec.states || [],
      functions: state.partialSpec.functions || [],
      onErrors: state.partialSpec.onErrors || []
    } as WorkflowSpecification;
  }, [state.partialSpec, state.hasMinimalData]);

  const reset = useCallback(() => {
    setState({
      phase: 'idle',
      partialSpec: null,
      renderableNodes: [],
      renderableEdges: [],
      visibleNodeIds: new Set(),
      progress: 0,
      errors: [],
      isValid: false,
      hasMinimalData: false
    });
    processedChunks.current.clear();
  }, []);

  return {
    ...state,
    processChunk,
    getDisplayableWorkflow,
    reset,
    canRender: state.hasMinimalData && state.renderableNodes.length > 0
  };
}

function mergeWorkflowChunk(
  existing: Partial<WorkflowSpecification> | null,
  chunk: WorkflowChunk
): Partial<WorkflowSpecification> {
  const current = existing || {};

  // If chunk contains full spec in partialSpec, merge states with existing
  if (chunk.partialSpec && chunk.partialSpec.states && chunk.partialSpec.states.length > 0) {
    console.log('📦 Merging spec from chunk:', chunk.partialSpec.name, 'with', chunk.partialSpec.states.length, 'new states');
    const existingStates = current.states || [];
    const newStates = chunk.partialSpec.states || [];

    // Merge states - keep existing and add new ones
    const mergedStates = [...existingStates];
    for (const newState of newStates) {
      const existingIndex = mergedStates.findIndex(s => s.name === newState.name);
      if (existingIndex >= 0) {
        // Update existing state
        mergedStates[existingIndex] = { ...mergedStates[existingIndex], ...newState };
      } else {
        // Add new state
        mergedStates.push(newState);
      }
    }

    return {
      ...current,
      ...chunk.partialSpec,
      states: mergedStates
    };
  }

  // If chunk data is a complete workflow spec, merge it with existing
  if (chunk.data && chunk.data.states && Array.isArray(chunk.data.states)) {
    console.log('📝 Merging workflow from chunk data:', chunk.data.name, 'with', chunk.data.states.length, 'new states');
    const existingStates = current.states || [];
    const newStates = chunk.data.states || [];

    // Merge states - keep existing and add new ones
    const mergedStates = [...existingStates];
    for (const newState of newStates) {
      const existingIndex = mergedStates.findIndex(s => s.name === newState.name);
      if (existingIndex >= 0) {
        // Update existing state
        mergedStates[existingIndex] = { ...mergedStates[existingIndex], ...newState };
      } else {
        // Add new state
        mergedStates.push(newState);
      }
    }

    return {
      ...current,
      ...chunk.data,
      states: mergedStates
    };
  }

  switch (chunk.phase) {
    case 'metadata':
      return {
        ...current,
        ...chunk.data
      };

    case 'skeleton':
      return {
        ...current,
        start: chunk.data.start || current.start,
        states: chunk.data.states || current.states
      };

    case 'states':
      // Use the whole data if it's a complete spec
      if (chunk.data && chunk.data.states) {
        return {
          ...current,
          ...chunk.data
        };
      }

      if (chunk.component.startsWith('state_')) {
        const stateName = chunk.component.replace('state_', '').replace('_fallback', '');
        const states = current.states || [];
        const stateIndex = states.findIndex(s => s.name === stateName);

        if (stateIndex >= 0) {
          // Update existing state
          const updatedStates = [...states];
          updatedStates[stateIndex] = { ...updatedStates[stateIndex], ...chunk.data };
          return { ...current, states: updatedStates };
        } else {
          // Add new state
          return { ...current, states: [...states, chunk.data] };
        }
      }
      return current;

    case 'functions':
      if (chunk.component.startsWith('function_')) {
        const functions = current.functions || [];
        return {
          ...current,
          functions: [...functions, chunk.data]
        };
      }
      return current;

    case 'validation':
      if (chunk.component === 'error_handling') {
        return {
          ...current,
          onErrors: chunk.data.onErrors
        };
      }
      return current;

    case 'complete':
      // Use the complete spec from the chunk
      return chunk.partialSpec;

    default:
      return current;
  }
}

function convertToRenderableFormat(partialSpec: Partial<WorkflowSpecification> | null) {
  if (!partialSpec?.states) {
    return { nodes: [], edges: [] };
  }

  const nodes = partialSpec.states.map((state, index) => ({
    id: state.name,
    type: getNodeType(state.type),
    position: { x: index * 200, y: index * 100 },
    data: {
      label: state.name,
      description: state.description || '',
      stateType: state.type || 'operation',
      actions: state.actions || [],
      conditions: state.conditions || [],
      branches: state.branches || []
    }
  }));

  const edges = [];
  for (const state of partialSpec.states) {
    if (state.transition && typeof state.transition === 'string') {
      edges.push({
        id: `${state.name}-${state.transition}`,
        source: state.name,
        target: state.transition,
        type: 'smoothstep'
      });
    }
  }

  return { nodes, edges };
}

function getNodeType(stateType?: string): string {
  switch (stateType) {
    case 'switch':
      return 'decision';
    case 'parallel':
      return 'parallel';
    case 'foreach':
      return 'foreach';
    case 'operation':
    default:
      return 'operation';
  }
}
