// import { useCallback } from "react";
// import { WorkflowSpecification } from "../lib/types";
// import { useIntelligenceStream, UseIntelligenceStreamOptions } from "./useIntelligenceStream";


// // Enhanced hook that bridges meta-agent with canvas
// export function useIntelligenceCanvasIntegration(options: UseIntelligenceStreamOptions) {
//   const intelligence = useIntelligenceStream(options);
//   const [dslStore] = useDslStore(); // Your existing DSL store
//   const [tasksStore] = useTasksStore(); // Your existing tasks store

//   // Handler for workflow updates from AI
//   const handleWorkflowUpdate = useCallback((workflow: WorkflowSpecification) => {
//     // Update DSL store with new workflow
//     dslStore.updateWorkflow(workflow);
    
//     // Update canvas nodes
//     const nodes = convertWorkflowToNodes(workflow);
//     dslStore.updateNodes(nodes);
//   }, [dslStore]);

//   // Handler for sending current canvas state to AI
//   const sendCanvasContext = useCallback(async (message: string) => {
//     const currentWorkflow = dslStore.getCurrentWorkflow();
//     const currentNodes = dslStore.getNodes();
    
//     // Send message with canvas context
//     await intelligence.sendMessage(message, {
//       currentWorkflow,
//       currentNodes,
//       canvasState: dslStore.getFullState()
//     });
//   }, [intelligence, dslStore]);

//   return {
//     ...intelligence,
//     handleWorkflowUpdate,
//     sendCanvasContext
//   };
// }
