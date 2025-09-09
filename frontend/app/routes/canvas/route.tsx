import { type LoaderFunctionArgs } from "react-router";
import Canvas from "./components/Canvas";
import { getStepByNodeType } from "./components/modals";
import { type StepConfigurationValues } from "./components/modals/types";
import { initialMockEdges, initialMockNodes } from "./utils/mockData";

export async function loader({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const configNodeId = url.searchParams.get("configure");

  // In a real app, you'd fetch this from an API
  // For now, we'll use the initial data
  let nodes = [...initialMockNodes];

  if (configNodeId) {
    const configNode = nodes.find((node) => node.id === configNodeId);
    if (configNode) {
      const step = getStepByNodeType(configNode.data.type);

      if (step) {
        // Build configuration values from URL params or defaults
        const configValues: StepConfigurationValues = {};

        step.inputs.forEach((input) => {
          const urlValue = url.searchParams.get(`config_${input.fieldName}`);
          const existingValue = configNode.data.config?.[input.fieldName];

          configValues[input.fieldName] =
            urlValue ??
            (typeof existingValue === "string" ||
            typeof existingValue === "number" ||
            typeof existingValue === "boolean"
              ? existingValue
              : input.defaultValue ?? "");
        });

        return {
          nodes,
          edges: initialMockEdges,
          configStep: step,
          configValues,
          configNodeId,
          isModalOpen: true,
        };
      }
    }
  }

  return {
    nodes,
    edges: initialMockEdges,
    configStep: null,
    configValues: {},
    configNodeId: null,
    isModalOpen: false,
  };
}

export default function CanvasRoute() {
  return <Canvas />;
}
