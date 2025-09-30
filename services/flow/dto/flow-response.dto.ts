export interface FlowResponseDto {
  id: string;
  name: string;
  description?: string;
  category?: string;
  specification?: any;
  status: string;
  createdBy: string;
  createdAt: Date;
}
