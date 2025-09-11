export interface WorkflowStatusRequestDto {
  workflowId: string;
}

export interface WorkflowStatusResponseDto {
  workflowId: string;
  status: Record<string, any>;
}
