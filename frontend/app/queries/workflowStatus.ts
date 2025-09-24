
// TODO: Either delete this or refactor this when step execution service is ready

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import Client, { Local } from "../../service-client";

const client = new Client(Local);

/**
 * Check if workflow has reached a terminal state (completed or failed)
 */
function isWorkflowTerminal(statusData: any): boolean {
    if (!statusData) return false;

    const workflowStatus = statusData.data?.data?.status;
    if (!workflowStatus) return false;

    const steps = Object.values(workflowStatus) as any[];

    // Find the main workflow step
    const mainStep = steps.find((step: any) => step.name === "main");
    if (mainStep) {
        const status = mainStep.status?.toUpperCase();
        return (
            status === "COMPLETED" ||
            status === "FAILED" ||
            status === "SUCCESS" ||
            status === "ERROR"
        );
    }

    // Fallback: check if all steps are in terminal states
    const allTerminal = steps.every((step: any) => {
        const status = step.status?.toUpperCase();
        return (
            status === "COMPLETED" ||
            status === "FAILED" ||
            status === "SUCCESS" ||
            status === "ERROR"
        );
    });

    return allTerminal;
}

/**
 * Custom hook to manage the execution and status polling of a backend workflow.
 *
 * @param pollInterval - The interval in milliseconds to poll for status updates. Defaults to 2000ms.
 */
export function useWorkflow(pollInterval: number = 2000) {
    const [workflowId, setWorkflowId] = useState<string | null>(null);

    // Mutation for executing the workflow.
    // This handles the POST request to start the workflow.
    const executionMutation = useMutation({
        mutationFn: ({
            workflowJson,
            variables,
        }: {
            workflowJson: Record<string, any>;
            variables?: Record<string, any>;
        }) => {
            return client.workflow.executeWorkflow({ workflowJson, variables });
        },
        onSuccess: (data) => {
            // When execution is successful, store the workflowId to start polling.
            console.log("Workflow execution successful:", data);
            console.log("Setting workflowId:", data.data.workflowId);
            console.log("Full response data:", JSON.stringify(data, null, 2));
            setWorkflowId(data.data.workflowId);
        },
    });

    // Query for fetching the workflow status.
    // This will automatically refetch at the specified interval.
    const statusQuery = useQuery({
        // The query key includes the workflowId to ensure it's unique.
        queryKey: ["workflowStatus", workflowId],
        queryFn: async () => {
            if (!workflowId) {
                // This should not happen if `enabled` is working correctly, but it's good practice.
                console.log("No workflowId available for status query");
                return null;
            }
            console.log("Fetching status for workflowId:", workflowId);
            return client.workflow.getWorkflowStatus({ workflowId });
        },
        // Only enable this query when we have a workflowId.
        enabled: !!workflowId,
        refetchInterval: (data) => {
            if (!data) return pollInterval;

            const isTerminal = isWorkflowTerminal(data.state);

            return isTerminal ? false : pollInterval;
        },
        refetchIntervalInBackground: true,
    });

    const isWorkflowInTerminalState = statusQuery.data
        ? isWorkflowTerminal(statusQuery.data)
        : false;
    const shouldShowFetching =
        statusQuery.isFetching && !isWorkflowInTerminalState;

    return {
        execute: executionMutation.mutate,
        isExecuting: executionMutation.isPending,
        executionError: executionMutation.error,
        workflowId,
        status: statusQuery.data,
        isFetchingStatus: shouldShowFetching,
        statusError: statusQuery.error,
    };
}