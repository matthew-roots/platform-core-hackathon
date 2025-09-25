// import React from 'react';
// import { WorkflowEditor } from './components/WorkflowEditor';
import { EnhancedWorkflowEditor } from "./components/EnhancedWorkflowEditor";

export function loader() {
  return null;
}

// Default export for the route component
export default function Canvas() {
  return <EnhancedWorkflowEditor />;
}
