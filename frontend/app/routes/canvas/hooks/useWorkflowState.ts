import React, { useCallback } from "react";
import { useMachine } from "@xstate/react";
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
import { workflowMachine } from "../machines/workflowMachine";
import type { NodeData } from "../lib/workflow-transformer";

export function useWorkflowState() {
  const [state, send] = useMachine(workflowMachine);
  
  const [nodes, setNodes, onNodesChange] = useNodesState(state.context.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(state.context.edges);

  React.useEffect(() => {
    setNodes(state.context.nodes);
    setEdges(state.context.edges);
  }, [state.context.nodes, state.context.edges, setNodes, setEdges]);

  const syncState = useCallback(() => {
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
      onNodesChange(changes);

      const positionChanges = changes.filter(
        (change) => change.type === "position" && change.dragging === false,
      );

      if (positionChanges.length > 0) {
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
      onEdgesChange(changes);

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

  const handleNodeSelect = useCallback(
    (nodeId: string) => {
      send({ type: "NODE.SELECT", nodeId });
    },
    [send],
  );

  const handleNodeDeselect = useCallback(() => {
    send({ type: "NODE.DESELECT" });
  }, [send]);

  const handleSaveNodeConfig = useCallback(
    (nodeId: string, config: any) => {
      send({
        type: "CONFIG.SAVE",
        nodeId,
        config,
      });
    },
    [send],
  );

  const handleUpdateNodeConfig = useCallback(
    (nodeId: string, config: any) => {
      send({ type: "CONFIG.UPDATE", nodeId, config });
    },
    [send],
  );

  const handleClearCanvas = useCallback(() => {
    send({ type: "CANVAS.CLEAR" });
  }, [send]);

  const getSelectedNodeData = useCallback(() => {
    return state.context.selectedNodeId
      ? state.context.nodes.find((n) => n.id === state.context.selectedNodeId)?.data || null
      : null;
  }, [state.context.selectedNodeId, state.context.nodes]);

  return {
    state,
    nodes,
    edges,
    onConnect,
    handleNodesChange,
    handleEdgesChange,
    handleAddNode,
    handleNodeSelect,
    handleNodeDeselect,
    handleSaveNodeConfig,
    handleUpdateNodeConfig,
    handleClearCanvas,
    getSelectedNodeData,
    syncState,
  };
}
