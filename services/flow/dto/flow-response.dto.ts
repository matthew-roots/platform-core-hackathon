export interface FlowResponseDto {
  id: string;
  name: string;
  description?: string;
  category?: string;
  configuration?: any;
  isActive: boolean;
  createdBy: string;
  createdAt: Date;
}
