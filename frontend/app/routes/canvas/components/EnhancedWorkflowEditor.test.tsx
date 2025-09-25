import React from "react";
import {
  useGlobalState,
  useCanvasState,
} from "../../../lib/state/GlobalStateProvider";

export function EnhancedWorkflowEditor() {
  try {
    const { send } = useGlobalState();
    const canvasState = useCanvasState();

    return (
      <div className="p-8">
        <h1>Enhanced Workflow Editor Test</h1>
        <p>Global state is working!</p>
        <p>Nodes count: {canvasState.nodes.length}</p>
        <p>Edges count: {canvasState.edges.length}</p>
      </div>
    );
  } catch (error) {
    return (
      <div className="p-8 text-red-600">
        <h1>Global State Error</h1>
        <p>{(error as Error).message}</p>
      </div>
    );
  }
}
