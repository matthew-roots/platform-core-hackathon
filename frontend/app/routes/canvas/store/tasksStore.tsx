import { setup, assign } from "xstate";
import {
  type Edge,
  type NodeChange,
  type EdgeChange,
  applyNodeChanges,
  applyEdgeChanges,
  addEdge,
  type Connection,
} from "@xyflow/react";
import { type CustomNode } from "../components/nodes";
import { parseDslToGraph } from "../utils/parseToGraph";

// A more detailed type for a step from the mockDSL for parsing
type DslStep = { [key: string]: any };

interface DslMachineContext {
  nodes: CustomNode[];
  edges: Edge[];
}

type DslMachineEvent =
  | { type: "INITIALIZE_FROM_DSL"; dsl: DslStep[] }
  | { type: "INITIALIZE_EMPTY" }
  | { type: "NODES_CHANGED"; changes: NodeChange[] }
  | { type: "EDGES_CHANGED"; changes: EdgeChange[] }
  | { type: "CONNECTION_MADE"; connection: Connection }
  | { type: "ADD_NODE"; node: CustomNode }
  | { type: "UPDATE_NODE_PARAMS"; nodeId: string; params: Record<string, any> };

export const dslMachine = setup({
  types: {} as {
    context: DslMachineContext;
    events: DslMachineEvent;
  },
}).createMachine({
  id: "dslStore",
  initial: "empty",
  context: {
    nodes: [],
    edges: [],
  },
  states: {
    empty: {
      on: {
        INITIALIZE_FROM_DSL: {
          target: "ready",
          actions: assign(({ event }) => {
            return parseDslToGraph(event.dsl);
          }),
        },
        INITIALIZE_EMPTY: {
          target: "ready",
          actions: assign({
            nodes: [],
            edges: [],
          }),
        },
      },
    },
    ready: {
      on: {
        NODES_CHANGED: {
          actions: assign({
            nodes: ({ context, event }) =>
              applyNodeChanges(event.changes, context.nodes),
          }),
        },
        EDGES_CHANGED: {
          actions: assign({
            edges: ({ context, event }) =>
              applyEdgeChanges(event.changes, context.edges),
          }),
        },
        CONNECTION_MADE: {
          actions: assign({
            edges: ({ context, event }) =>
              addEdge(event.connection, context.edges),
          }),
        },
        ADD_NODE: {
          actions: assign({
            nodes: ({ context, event }) => [...context.nodes, event.node],
          }),
        },
        UPDATE_NODE_PARAMS: {
          actions: assign({
            nodes: ({ context, event }) =>
              context.nodes.map((node) =>
                node.id === event.nodeId
                  ? {
                      ...node,
                      data: { ...node.data, parameters: event.params },
                    }
                  : node,
              ),
          }),
        },
      },
    },
  },
});
