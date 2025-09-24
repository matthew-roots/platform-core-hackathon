import type { WorkItem } from "./types";

export const getStatusConfig = (status: WorkItem['status']) => {
  switch (status) {
    case 'QUEUED':
      return {
        label: 'Queued',
        className: 'bg-blue-50 text-blue-700 border-blue-200',
        dotColor: 'bg-blue-500'
      };
    case 'in_progress':
      return {
        label: 'In Progress',
        className: 'bg-blue-50 text-blue-700 border-blue-200',
        dotColor: 'bg-blue-500'
      };
    case 'COMPLETED':
      return {
        label: 'Completed',
        className: 'bg-[#ecfdf3] text-[#067647] border-[#abefc6]',
        dotColor: 'bg-[#17b26a]'
      };
    case 'FAILED':
      return {
        label: 'Failed',
        className: 'bg-gray-50 text-gray-700 border-gray-200',
        dotColor: 'bg-gray-500'
      };
    default:
      return {
        label: 'Not Started',
        className: 'bg-gray-50 text-gray-700 border-gray-200',
        dotColor: 'bg-gray-500'
      };
  }
};

export const getProgressPercentage = (processingTime?: number): number => {
  if (!processingTime) return 0;
  // Map processing time to progress percentage based on Figma design
  if (processingTime <= 15) return 100; // completed quickly
  if (processingTime <= 30) return 75;
  if (processingTime <= 45) return 50;
  return 25;
};

export const getStatusColor = (status: string) => {
  switch (status.toLowerCase()) {
    case 'completed':
      return 'bg-green-500';
    case 'in progress':
    case 'in_progress':
      return 'bg-blue-500';
    case 'not started':
    case 'not_started':
      return 'bg-gray-400';
    default:
      return 'bg-gray-400';
  }
};
