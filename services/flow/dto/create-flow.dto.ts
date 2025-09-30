export interface CreateFlowDto {
  name: string;
  projectId: string;
  description?: string;
  category?: string;
  specification?: any;
}
