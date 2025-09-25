export interface FlowExecutionsRequestDto {
  flowId: string;
}

export interface FlowExecutionDto {
  id: string;
  organizationId: string;
  flowId: string;
  status: string;
  input?: any;
  output?: any;
  error?: any;
  temporal_workflow_id?: string;
  temporal_run_id?: string;
  startedAt: string;
  completedAt?: string;
  createdAt: string;
  createdBy: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface FlowExecutionsResponseDto {
  flowExecutions: FlowExecutionDto[];
  total: number;
}