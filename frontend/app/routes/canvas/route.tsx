import React from "react";
import { WorkflowEditor } from "./components/canvas/WorkflowEditor";

export function loader() {
  return null;
}

// Default export for the route component
export default function Canvas() {
  return <WorkflowEditor />;
}
