import React, { useEffect, useState } from 'react';
import { X, Download01, RefreshCcw01 } from '@untitledui/icons';
import { WorkflowRunDetails } from './WorkflowRunDetails';

interface FlowExecution {
  id: string;
  status: string;
  startedAt: string;
  completedAt?: string;
  error?: any;
}

interface WorkflowRunsModalProps {
  isOpen: boolean;
  onClose: () => void;
  flowId: string;
  executions?: FlowExecution[];
  isLoading?: boolean;
  onRefresh?: () => void;
  onExport?: () => void;
}

const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const getStatusStyles = (status: string) => {
    const normalizedStatus = status.toLowerCase();
    
    if (normalizedStatus === 'success' || normalizedStatus === 'completed') {
      return {
        container: 'bg-[#ecfdf3] border-[#abefc6]',
        text: 'text-[#067647]'
      };
    }
    
    if (normalizedStatus === 'failed' || normalizedStatus === 'error') {
      return {
        container: 'bg-[#fef3f2] border-[#fecdca]',
        text: 'text-[#b42318]'
      };
    }
    
    // Default for running, pending, etc.
    return {
      container: 'bg-[#f9f5ff] border-[#e9d7fe]',
      text: 'text-[#6941c6]'
    };
  };

  const styles = getStatusStyles(status);
  const displayStatus = status.charAt(0).toUpperCase() + status.slice(1).toLowerCase();

  return (
    <div className={`${styles.container} box-border flex items-center px-[10px] py-[2px] rounded-[16px] border border-solid`}>
      <div className={`font-medium text-[14px] leading-[20px] ${styles.text}`}>
        {displayStatus}
      </div>
    </div>
  );
};

const formatTimestamp = (timestamp: string) => {
  try {
    const date = new Date(timestamp);
    return date.toLocaleString('en-US', {
      month: '2-digit',
      day: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    });
  } catch {
    return timestamp;
  }
};

const formatErrorMessage = (error: any) => {
  if (!error) return '-';
  
  if (typeof error === 'string') {
    return error.length > 80 ? `${error.substring(0, 80)}...` : error;
  }
  
  if (error.message) {
    const message = error.message;
    return message.length > 80 ? `${message.substring(0, 80)}...` : message;
  }
  
  return 'An error occurred during execution';
};

export const WorkflowRunsModal: React.FC<WorkflowRunsModalProps> = ({
  isOpen,
  onClose,
  flowId,
  executions = [],
  isLoading = false,
  onRefresh,
  onExport
}) => {
  const [isVisible, setIsVisible] = useState(false);
  const [selectedExecution, setSelectedExecution] = useState<FlowExecution | null>(null);

  useEffect(() => {
    if (isOpen) {
      setIsVisible(true);
    } else {
      // Reset selected execution when modal closes
      setSelectedExecution(null);
      // Delay hiding to allow slide-down animation
      const timer = setTimeout(() => setIsVisible(false), 300);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  if (!isVisible) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      {/* Backdrop */}
      <div 
        className="fixed inset-0 bg-black/20"
        onClick={onClose}
      />
      
      {/* Slide-up Panel */}
      <div 
        className={`relative bg-white rounded-t-[12px] shadow-[0px_-12px_16px_-4px_rgba(10,13,18,0.08),0px_4px_6px_-2px_rgba(10,13,18,0.03),0px_2px_2px_-1px_rgba(10,13,18,0.04)] border border-[#e9eaeb] w-full h-[485px] overflow-hidden transition-transform duration-300 ease-out ${
          isOpen ? 'translate-y-0' : 'translate-y-full'
        }`}
      >
        {/* Header */}
        <div className="bg-white flex flex-col gap-[20px] border-b border-[#e9eaeb]">
          <div className="flex gap-[16px] items-start pb-0 pt-[20px] px-[24px]">
            <div className="flex-1 flex flex-col gap-[2px] items-start justify-center">
              <div className="flex gap-[8px] items-center w-full">
                <div className="font-semibold text-[18px] leading-[28px] text-[#181d27]">
                  Runs
                </div>
                <div className="bg-[#f9f5ff] border border-[#e9d7fe] flex items-center px-[8px] py-[2px] rounded-[16px]">
                  <div className="font-medium text-[12px] leading-[18px] text-[#6941c6]">
                    {executions.length}
                  </div>
                </div>
              </div>
            </div>
            
            <div className="flex gap-[12px] items-center">
              {onExport && (
                <button
                  onClick={onExport}
                  className="flex gap-[4px] items-center justify-center px-[14px] py-[10px] rounded-[8px] hover:bg-gray-50 transition-colors"
                >
                  <Download01 className="w-[20px] h-[20px] text-[#535862]" />
                  <span className="font-semibold text-[14px] leading-[20px] text-[#535862]">
                    Export
                  </span>
                </button>
              )}
              
              {onRefresh && (
                <button
                  onClick={onRefresh}
                  className="flex gap-[4px] items-center justify-center px-[14px] py-[10px] rounded-[8px] hover:bg-gray-50 transition-colors"
                  disabled={isLoading}
                >
                  <RefreshCcw01 className={`w-[20px] h-[20px] text-[#535862] ${isLoading ? 'animate-spin' : ''}`} />
                  <span className="font-semibold text-[14px] leading-[20px] text-[#535862]">
                    Refresh
                  </span>
                </button>
              )}
              
              <button
                onClick={onClose}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>
          </div>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-hidden">
          {selectedExecution ? (
            // Detailed view for selected execution
            <WorkflowRunDetails
              execution={{
                ...selectedExecution,
                flowVersion: 'v1.2.3',
                runType: 'Manual'
              }}
              nodes={[
                // Mock node data - will be replaced with actual API call
                {
                  id: '1',
                  name: 'Outlook Trigger',
                  icon: 'http://localhost:3845/assets/254db4b9af41026586c8a33acd7ed71100ec1309.png',
                  status: 'success',
                  timestamp: '2025-09-19T10:10:07.000Z',
                  message: '-',
                  steps: [
                    {
                      id: 's1',
                      step_name: 'Initializing InsurGPT analysis engine',
                      status: 'warning',
                      startedAt: '2025-09-19T10:01:07.000Z',
                      completedAt: '2025-09-19T10:01:08.000Z'
                    },
                    {
                      id: 's2',
                      step_name: 'Processing document DOC-382 for extraction',
                      status: 'warning',
                      startedAt: '2025-09-19T10:04:07.000Z',
                      completedAt: '2025-09-19T10:04:08.000Z'
                    },
                    {
                      id: 's3',
                      step_name: 'Applying extraction rules and classifications',
                      status: 'success',
                      startedAt: '2025-09-19T10:04:17.000Z',
                      completedAt: '2025-09-19T10:04:18.000Z'
                    }
                  ]
                },
                {
                  id: '2',
                  name: 'InsurGPT: Medical Records',
                  status: 'failed',
                  timestamp: '2025-09-19T10:10:08.000Z',
                  message: 'API timeout occurred during processing',
                  steps: [
                    {
                      id: 's4',
                      step_name: 'Running confidence score validation',
                      status: 'success',
                      startedAt: '2025-09-19T10:04:45.000Z',
                      completedAt: '2025-09-19T10:04:46.000Z'
                    },
                    {
                      id: 's5',
                      step_name: 'Document analysis completed with 99% confidence',
                      status: 'success',
                      startedAt: '2025-09-19T10:05:12.000Z',
                      completedAt: '2025-09-19T10:05:13.000Z'
                    },
                    {
                      id: 's6',
                      step_name: 'Initializing InsurGPT analysis engine',
                      status: 'warning',
                      startedAt: '2025-09-19T10:05:15.000Z',
                      completedAt: '2025-09-19T10:05:16.000Z'
                    }
                  ]
                }
              ]}
              onBack={() => setSelectedExecution(null)}
              onExport={onExport}
            />
          ) : (
            // Runs list view
            <div className="flex-1 overflow-auto">
              {isLoading ? (
                <div className="flex items-center justify-center h-32">
                  <div className="text-[#535862]">Loading executions...</div>
                </div>
              ) : executions.length === 0 ? (
                <div className="flex items-center justify-center h-32">
                  <div className="text-[#535862]">No executions found</div>
                </div>
              ) : (
                <table className="w-full">
                  {/* Table Header */}
                  <thead>
                    <tr>
                      <th className="bg-white border-b border-[#e9eaeb] h-[44px] px-[24px] py-[12px] text-left">
                        <div className="flex gap-[4px] items-center">
                          <span className="font-semibold text-[12px] leading-[18px] text-[#717680]">
                            Started At
                          </span>
                        </div>
                      </th>
                      <th className="bg-white border-b border-[#e9eaeb] h-[44px] px-[24px] py-[12px] text-left">
                        <div className="flex gap-[4px] items-center">
                          <span className="font-semibold text-[12px] leading-[18px] text-[#717680]">
                            Status
                          </span>
                        </div>
                      </th>
                      <th className="bg-white border-b border-[#e9eaeb] h-[44px] px-[24px] py-[12px] text-left">
                        <div className="flex gap-[4px] items-center">
                          <span className="font-semibold text-[12px] leading-[18px] text-[#717680]">
                            Message
                          </span>
                        </div>
                      </th>
                    </tr>
                  </thead>
                  
                  {/* Table Body */}
                  <tbody>
                    {executions.map((execution, index) => (
                      <tr
                        key={execution.id}
                        className={`${index % 2 === 0 ? 'bg-[#fdfdfd]' : 'bg-white'} hover:bg-gray-50 cursor-pointer transition-colors`}
                        onClick={() => setSelectedExecution(execution)}
                      >
                        <td className="border-b border-[#e9eaeb] h-[72px] px-[24px] py-[16px]">
                          <div className="flex flex-col items-start">
                            <div className="font-medium text-[14px] leading-[20px] text-[#181d27]">
                              {formatTimestamp(execution.startedAt)}
                            </div>
                          </div>
                        </td>
                        <td className="border-b border-[#e9eaeb] h-[72px] px-[24px] py-[16px]">
                          <StatusBadge status={execution.status} />
                        </td>
                        <td className="border-b border-[#e9eaeb] h-[72px] px-[24px] py-[16px]">
                          <div className="flex flex-col items-start">
                            <div className="font-normal text-[14px] leading-[20px] text-[#535862]">
                              {formatErrorMessage(execution.error)}
                            </div>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
