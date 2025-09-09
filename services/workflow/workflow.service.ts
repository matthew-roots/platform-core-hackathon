import { Client, Connection } from "@temporalio/client";
import type {
  WorkflowStatusRequestDto,
  WorkflowStatusResponseDto,
} from "./dto/workflow-status.dto";
import type {
  WorkflowExecutionRequestDto,
  WorkflowExecutionResponseDto,
} from "./dto/workflow-execution.dto";

let temporalClient: Client | null = null;

/**
 * Get or create the Temporal client instance
 */
async function getTemporalClient(): Promise<Client> {
  if (!temporalClient) {
    try {
      // Use hardcoded values for now to match working test
      const host = "localhost:7233";
      const namespace = "default";

      const connection = await Connection.connect({
        address: host,
        tls: false,
      });

      temporalClient = new Client({
        connection,
        namespace: namespace,
      });
    } catch (error) {
      console.error("Failed to connect to Temporal:", error);
      throw error;
    }
  }

  return temporalClient;
}

export const workflowService = {
  async getWorkflowStatus(
    params: WorkflowStatusRequestDto,
  ): Promise<WorkflowStatusResponseDto> {
    const client = await getTemporalClient();
    const handle = client.workflow.getHandle(params.workflowId);

    const workflowStatus = await handle.query("get_workflow_status");

    return {
      workflowId: params.workflowId,
      status: workflowStatus as Record<string, any>,
    };
  },

  async executeWorkflow(
    request: WorkflowExecutionRequestDto,
  ): Promise<WorkflowExecutionResponseDto> {
    // Validate that blob_url is provided in variables
    if (!request.variables?.blob_url) {
      throw new Error("blob_url is required in variables");
    }

    const client = await getTemporalClient();

    // Clone the workflow JSON to avoid mutating the original
    const workflowJson = JSON.parse(JSON.stringify(request.workflowJson));
    
    // Inject setBlobUrl task at the beginning of the do array
    const setBlobUrlTask = {
      setBlobUrl: {
        set: {
          blob_url: request.variables.blob_url
        }
      }
    };
    
    // Ensure do array exists and prepend the setBlobUrl task
    if (!workflowJson.do) {
      workflowJson.do = [];
    }
    workflowJson.do.unshift(setBlobUrlTask);

    // Create DSLInput structure matching Python expectations
    const dslInput = {
      workflow: workflowJson,
      variables: request.variables,
    };

    // Generate unique workflow ID
    const workflowId = crypto.randomUUID();

    // Start DSLWorkflow via Temporal
    const handle = await client.workflow.start("DSLWorkflow", {
      args: [dslInput],
      taskQueue: "local-task-queue",
      workflowId: workflowId,
    });

    return {
      workflowId: handle.workflowId,
      status: "SUBMITTED",
    };
  },
};
