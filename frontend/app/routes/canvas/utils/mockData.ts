import { createNodeData, CustomNode } from "../components/nodes";

export const initialMockNodes: CustomNode[] = [
  {
    id: "1",
    type: "trigger",
    position: { x: 100, y: 100 },
    data: createNodeData("trigger", "Outlook Trigger", { id: "1" }),
  },
  {
    id: "2",
    type: "igpt",
    position: { x: 400, y: 100 },
    data: createNodeData("igpt", "IGPT: Data Extraction", {
      id: "2",
      isDraft: true,
    }),
  },
  {
    id: "3",
    type: "human",
    position: { x: 700, y: 100 },
    data: createNodeData("human", "Human Review", { id: "3" }),
  },
  {
    id: "4",
    type: "http",
    position: { x: 1000, y: 100 },
    data: createNodeData("http", "HTTP: Submit Claim", { id: "4" }),
  },
];

export const initialMockEdges = [
  {
    id: "e1-2",
    source: "1",
    target: "2",
    animated: true,
  },
  {
    id: "e2-3",
    source: "2",
    target: "3",
    animated: true,
  },
  {
    id: "e3-4",
    source: "3",
    target: "4",
    animated: true,
  },
];
