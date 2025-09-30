import type { WorkItem } from "./types";

export const getStatusConfig = (status: WorkItem['status']) => {
  switch (status) {
    case 'QUEUED':
      return {
        label: 'Queued',
        className: 'bg-blue-50 text-blue-700 border-blue-200',
        dotColor: 'bg-blue-500'
      };
    case 'IN_PROGRESS':
      return {
        label: 'In Progress',
        className: 'bg-blue-50 text-blue-700 border-blue-200',
        dotColor: 'bg-blue-500'
      };
    case 'DEFERRED':
      return {
        label: 'Deferred',
        className: 'bg-yellow-50 text-yellow-700 border-yellow-200',
        dotColor: 'bg-yellow-500'
      };
    case 'REVIEW':
      return {
        label: 'Review',
        className: 'bg-purple-50 text-purple-700 border-purple-200',
        dotColor: 'bg-purple-500'
      };
    case 'COMPLETE':
      return {
        label: 'Complete',
        className: 'bg-[#ecfdf3] text-[#067647] border-[#abefc6]',
        dotColor: 'bg-[#17b26a]'
      };
    case 'CLOSED':
      return {
        label: 'Closed',
        className: 'bg-gray-50 text-gray-700 border-gray-200',
        dotColor: 'bg-gray-500'
      };
    case 'FAILED':
      return {
        label: 'Failed',
        className: 'bg-red-50 text-red-700 border-red-200',
        dotColor: 'bg-red-500'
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
  switch (status) {
    case 'COMPLETE':
      return 'bg-green-500';
    case 'IN_PROGRESS':
      return 'bg-blue-500';
    case 'QUEUED':
      return 'bg-blue-400';
    case 'DEFERRED':
      return 'bg-yellow-500';
    case 'REVIEW':
      return 'bg-purple-500';
    case 'CLOSED':
      return 'bg-gray-500';
    case 'FAILED':
      return 'bg-red-500';
    default:
      return 'bg-gray-400';
  }
};
