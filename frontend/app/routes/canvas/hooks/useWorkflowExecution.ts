import { useCallback, useState } from "react";
import type { Node } from "@xyflow/react";
import { serialize } from "../lib/workflow-transformer";
import type { NodeData, WorkflowContext } from "../lib/workflow-transformer";
import { useCreateFlow, useExecuteWorkflow } from "../../../queries/flows";
import { useConfiguration } from "../../../queries/variables";

const extractBlobUrlFromManualFileUpload = (nodes: Node<NodeData>[]): string | null => {
  const manualFileUploadNode = nodes.find(
    (node) => node.data.type === "trigger/manual_file_upload@1.0.0" || 
              node.data.type === "Manual File Upload" ||
              node.data.label === "Manual File Upload"
  );

  if (!manualFileUploadNode) {
    return null;
  }

  const uploadedFiles = manualFileUploadNode.data.config?.output?.files;
  if (uploadedFiles && Array.isArray(uploadedFiles) && uploadedFiles.length > 0) {
    const firstFile = uploadedFiles[0];
    return firstFile.storageId || null;
  }

  return null;
};

const projectId = import.meta.env.VITE_DEFAULT_PROJECT_ID;

export function useWorkflowExecution(): {
  currentFlowId: string | null;
  currentConfigurationId: string | null;
  currentExecutionId: string | null;
  setCurrentConfigurationId: (id: string | null) => void;
  handleSaveFlow: (context: WorkflowContext) => Promise<any>;
  handleRunWorkflow: (context: WorkflowContext) => Promise<void>;
  handleRefreshRuns: () => void;
  createFlowMutation: any;
  executeWorkflowMutation: any;
} {
  const [currentFlowId, setCurrentFlowId] = useState<string | null>(null);
  const [currentConfigurationId, setCurrentConfigurationId] = useState<string | null>(null);
  const [currentExecutionId, setCurrentExecutionId] = useState<string | null>(null);

  const createFlowMutation = useCreateFlow();
  const executeWorkflowMutation = useExecuteWorkflow();

  const configurationQuery = useConfiguration(currentConfigurationId || "");

  const handleSaveFlow = useCallback(async (context: WorkflowContext) => {
    const dsl = serialize(context);

    try {
      const response = await createFlowMutation.mutateAsync({
        name: dsl.workflow.document.name,
        projectId: projectId,
        description: "test flow for me",
        configuration: dsl.workflow,
      });

      if (response && typeof response === "object" && "id" in response) {
        setCurrentFlowId(response.id as string);
      }

      return response;
    } catch (error) {
      console.error("Failed to save flow:", error);
      throw error;
    }
  }, [createFlowMutation]);

  const handleRunWorkflow = useCallback(async (context: WorkflowContext) => {
    try {
      const dsl = serialize(context);
      console.log('Serialized DSL:', JSON.stringify(dsl.workflow, null, 2));

      const blobUrl = extractBlobUrlFromManualFileUpload(context.nodes);

      const configurationData = configurationQuery.data as any;
      const variables = {
        ...(configurationData?.data?.value || {}),
        ...(blobUrl && { blob_url: blobUrl }),
      };

      console.log('Workflow variables:', variables);

      const response = await executeWorkflowMutation.mutateAsync({
        workflowJSON: dsl.workflow,
        variables,
      });

      if (response && typeof response === "object") {
        if ("executionId" in response) {
          setCurrentExecutionId(response.executionId as string);
          console.log("Workflow execution started with ID:", response.executionId);
        } else if ("workflowId" in response) {
          setCurrentExecutionId(response.workflowId as string);
          console.log("Workflow execution started with workflow ID:", response.workflowId);
        } else {
          console.log("Workflow execution started successfully:", response);
        }
      }
    } catch (error) {
      console.error("Failed to execute workflow:", error);
    }
  }, [executeWorkflowMutation, configurationQuery.data]);

  const handleRefreshRuns = useCallback(() => {
    console.log("Refreshing workflow runs...");
  }, []);

  return {
    currentFlowId,
    currentConfigurationId,
    currentExecutionId,
    setCurrentConfigurationId,
    handleSaveFlow,
    handleRunWorkflow,
    handleRefreshRuns,
    createFlowMutation,
    executeWorkflowMutation,
  };
}
