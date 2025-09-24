export interface WorkflowExecutionRequestDto {
  workflowJson: Record<string, any>;
  variables: Record<string, any>;
}

export interface WorkflowExecutionResponseDto {
  workflowId: string;
  status: string;
}
