import { type Edge } from "@xyflow/react";
import { createNodeData, type CustomNode } from "../components/nodes";
import { splitConditionNameIntoParts } from ".";
import { CaseNodeCases } from "../types";

type DslStep = { [key: string]: any };

/**
 * Parses a DSL 'do' array into React Flow nodes and edges.
 *
 * @param dslDoArray - The array of steps from the DSL.
 * @returns An object containing the lists of nodes and edges.
 */
export function parseDslToGraph(dslDoArray: DslStep[]): {
  nodes: CustomNode[];
  edges: Edge[];
} {
  const nodes: CustomNode[] = [];
  const edges: Edge[] = [];
  const stepMap = new Map(dslDoArray.map((step) => Object.entries(step)[0]));

  let lastNodeId: string | null = null;
  let i = 0;

  while (i < dslDoArray.length) {
    const step = dslDoArray[i];
    const [stepName, stepDetails] = Object.entries(step)[0];

    let currentNode: CustomNode | null = null;

    const nextStep = dslDoArray[i + 1];
    const thirdStep = dslDoArray[i + 2];
    if (
      stepDetails.call?.startsWith("ocr:") &&
      nextStep &&
      Object.values(nextStep)[0].set &&
      thirdStep &&
      Object.values(thirdStep)[0].call?.startsWith("llm_extraction:")
    ) {
      const classificationStepName = Object.keys(thirdStep)[0];
      const id = `group-${stepName}-${classificationStepName}`;
      currentNode = {
        id,
        type: "igpt",
        position: { x: 100 + nodes.length * 300, y: 100 },
        data: createNodeData(
          "igpt",
          "IGPT: FNOL Data Extraction & Document Classification",
          { id },
        ),
      };
      i += 3;
    } else if (stepDetails.switch) {
      const cases: CaseNodeCases[] = [];

      stepDetails.switch.forEach(
        (
          condition: { [key: string]: { then: string; when: string } },
          index: number,
        ) => {
          const { then: targetStepName, when: conditionDetail } =
            Object.values(condition)[0];
          const switchLength = stepDetails.switch.length;
          const meetingTask = dslDoArray[i + switchLength];

          if (stepMap.has(targetStepName)) {
            edges.push({
              id: `e-${stepName}-${targetStepName}`,
              source: stepName,
              target: targetStepName,
              // sourceHandle: `case-${index}`,
              label: Object.keys(condition)[0],
              animated: true,
            });

            if (meetingTask) {
              edges.push({
                id: `e-${targetStepName}-${Object.keys(meetingTask)[0]}`,
                source: targetStepName,
                target: Object.keys(meetingTask)[0],
                animated: true,
              });
            }
            const { operand1, operator, operand2 } = splitConditionNameIntoParts(conditionDetail);
            cases.push({
              caseName: Object.keys(condition)[0],
              condition: conditionDetail,
              nextNodeId: targetStepName,
              operand1,
              operator,
              operand2,
            });
          }
        },
      );
      currentNode = {
        id: stepName,
        type: "case",
        position: { x: 100 + nodes.length * 300, y: 100 },
        data: createNodeData("case", "Conditional: Case", {
          id: stepName,
          cases,
        }),
      };
      i++;
    } else if (stepDetails.call === "http") {
      currentNode = {
        id: stepName,
        type: "http",
        position: { x: 100 + nodes.length * 300, y: 100 },
        data: createNodeData("http", `HTTP: ${stepName}`, {
          id: stepName,
          ...stepDetails.with, // Pass parameters to node data
        }),
      };
      i++;
    } else if (stepDetails.call) {
      currentNode = {
        id: stepName,
        type: "igpt", // Default to a generic 'igpt' node
        position: { x: 100 + nodes.length * 300, y: 100 },
        data: createNodeData("igpt", `Task: ${stepName}`, { id: stepName }),
      };
      i++;
    }
    // --- Skip unhandled steps like 'set' ---
    else {
      i++;
      continue;
    }

    if (currentNode) {
      nodes.push(currentNode);
      if (lastNodeId && !edges.some((e) => e.target === currentNode?.id)) {
        edges.push({
          id: `e-${lastNodeId}-${currentNode.id}`,
          source: lastNodeId,
          target: currentNode.id,
          animated: true,
        });
      }
      lastNodeId = currentNode.id;
    }
  }

  return { nodes, edges };
}
