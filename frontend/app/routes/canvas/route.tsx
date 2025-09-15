import {
  // type LoaderFunctionArgs,
  type ActionFunctionArgs,
} from "react-router";
import Canvas from "./components/Canvas";
// import { initialMockEdges, initialMockNodes } from "./utils/mockData";

// export async function loader({ request }: LoaderFunctionArgs) {
//   // Only return initial data - no URL param handling
//   return {
//     nodes: initialMockNodes,
//     edges: initialMockEdges,
//   };
// }

export async function action({ request }: ActionFunctionArgs) {
  const formData = await request.formData();
  const intent = formData.get("intent");
  if (intent === "saveConfig") {
    // Extract form data
    const nodeId = formData.get("nodeId") as string;
    const configData: Record<string, any> = {};

    // Parse all config fields from form data
    for (const [key, value] of formData.entries()) {
      if (key.startsWith("config_")) {
        const fieldName = key.replace("config_", "");

        // Handle different value types
        let parsedValue: string | number | boolean = value as string;

        // Try to parse as number if it looks like a number
        if (
          typeof value === "string" &&
          value !== "" &&
          !isNaN(Number(value))
        ) {
          parsedValue = Number(value);
        }

        // Parse boolean values
        if (value === "true") {
          parsedValue = true;
        } else if (value === "false") {
          parsedValue = false;
        }

        configData[fieldName] = parsedValue;
      }
    }

    // Return the configuration data to be handled by the component
    return {
      success: true,
      nodeId,
      configData,
    };
  }

  return { success: false };
}

export default function CanvasRoute() {
  return <Canvas />;
}
