export interface StepExecutionsRequestDto {
  flowExecutionId: string;
}

export interface StepExecutionDto {
  id: string;
  organizationId: string;
  flowExecutionId: string;
  step_name: string;
  step_type: string;
  status: string;
  input?: any;
  output?: any;
  error?: any;
  retry_count: number;
  startedAt: string;
  completedAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface StepExecutionsResponseDto {
  stepExecutions: StepExecutionDto[];
  total: number;
}