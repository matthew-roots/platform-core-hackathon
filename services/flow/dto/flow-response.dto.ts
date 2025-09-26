export interface FlowResponseDto {
  id: string;
  name: string;
  description?: string;
  category?: string;
  configuration?: any;
  status: string;
  createdBy: string;
  createdAt: Date;
}
