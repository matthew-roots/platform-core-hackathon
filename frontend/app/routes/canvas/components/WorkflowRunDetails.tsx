import React, { useState } from 'react';
import { Download01, ChevronDown, ChevronRight } from '@untitledui/icons';

// Status badge component
const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const getStatusStyles = (status: string) => {
    switch (status.toLowerCase()) {
      case 'success':
        return {
          bg: 'bg-green-50',
          border: 'border-green-200',
          text: 'text-green-700'
        };
      case 'failed':
        return {
          bg: 'bg-red-50',
          border: 'border-red-200',
          text: 'text-red-700'
        };
      case 'warning':
        return {
          bg: 'bg-yellow-50',
          border: 'border-yellow-200',
          text: 'text-yellow-700'
        };
      case 'running':
        return {
          bg: 'bg-blue-50',
          border: 'border-blue-200',
          text: 'text-blue-700'
        };
      default:
        return {
          bg: 'bg-gray-50',
          border: 'border-gray-200',
          text: 'text-gray-700'
        };
    }
  };

  const styles = getStatusStyles(status);
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-sm font-medium border ${styles.bg} ${styles.border} ${styles.text}`}>
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
};

// Step execution row component  
interface StepExecutionRowProps {
  step: {
    id: string;
    step_name: string;
    status: string;
    startedAt?: string;
    completedAt?: string;
    error?: string;
    input?: any;
    output?: any;
  };
}

const StepExecutionRow: React.FC<StepExecutionRowProps> = ({ step }) => {
  const formatTimestamp = (timestamp?: string) => {
    if (!timestamp) return '-';
    return new Date(timestamp).toLocaleString('en-US', {
      month: '2-digit',
      day: '2-digit', 
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    });
  };

  return (
    <div className="bg-purple-50 border-b border-gray-200">
      <div className="grid grid-cols-[1fr_280px_500px] gap-0">
        {/* Step Column */}
        <div className="px-14 py-4 border-r border-gray-200">
          <div className="flex items-center">
            <div className="font-medium text-gray-900 text-sm leading-5">
              {step.step_name}
            </div>
          </div>
        </div>

        {/* Status Column */}
        <div className="px-6 py-4 border-r border-gray-200">
          <StatusBadge status={step.status} />
        </div>

        {/* Date & Time Column */}
        <div className="px-6 py-4">
          <div className="text-gray-600 text-sm leading-5">
            {formatTimestamp(step.completedAt || step.startedAt)}
          </div>
        </div>
      </div>
    </div>
  );
};

// Node row component with expandable step details
interface NodeRowProps {
  node: {
    id: string;
    name: string;
    icon?: string;
    status: string;
    timestamp: string;
    message?: string;
    steps: Array<{
      id: string;
      step_name: string;
      status: string;
      startedAt?: string;
      completedAt?: string;
      error?: string;
      input?: any;
      output?: any;
    }>;
  };
}

const NodeRow: React.FC<NodeRowProps> = ({ node }) => {
  const [isExpanded, setIsExpanded] = useState(false);

  const formatTimestamp = (timestamp: string) => {
    return new Date(timestamp).toLocaleString('en-US', {
      month: '2-digit',
      day: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    });
  };

  const truncateMessage = (message?: string) => {
    if (!message) return '-';
    return message.length > 50 ? `${message.substring(0, 50)}...` : message;
  };

  return (
    <>
      {/* Main node row */}
      <div className="bg-gray-50 border-b border-gray-200">
        <div className="grid grid-cols-[385px_131px_267px_510px_145px] gap-0">
          {/* Node Name Column */}
          <div className="px-6 py-4 border-r border-gray-200">
            <div className="flex items-center gap-3">
              {/* Expand/Collapse button */}
              <button
                onClick={() => setIsExpanded(!isExpanded)}
                className="p-1 hover:bg-gray-100 rounded transition-colors"
                disabled={node.steps.length === 0}
              >
                {node.steps.length > 0 ? (
                  isExpanded ? (
                    <ChevronDown className="h-4 w-4 text-gray-500" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-gray-500" />
                  )
                ) : (
                  <div className="h-4 w-4" />
                )}
              </button>

              {/* Node icon and name */}
              <div className="flex items-center gap-3">
                {node.icon && (
                  <div className="w-5 h-5 flex-shrink-0">
                    <img src={node.icon} alt="" className="w-full h-full" />
                  </div>
                )}
                <div className="font-medium text-gray-900 text-sm leading-5">
                  {node.name}
                </div>
              </div>
            </div>
          </div>

          {/* Status Column */}
          <div className="px-6 py-4 border-r border-gray-200">
            <StatusBadge status={node.status} />
          </div>

          {/* Log Date & Time Column */}
          <div className="px-6 py-4 border-r border-gray-200">
            <div className="text-gray-600 text-sm leading-5">
              {formatTimestamp(node.timestamp)}
            </div>
          </div>

          {/* Message Column */}
          <div className="px-6 py-4 border-r border-gray-200">
            <div className="text-gray-600 text-sm leading-5">
              {truncateMessage(node.message)}
            </div>
          </div>

          {/* Action Column */}
          <div className="px-6 py-4">
            <button className="text-gray-600 text-sm font-semibold hover:text-gray-800 transition-colors">
              View Details
            </button>
          </div>
        </div>
      </div>

      {/* Expanded step executions */}
      {isExpanded && node.steps.map((step) => (
        <StepExecutionRow key={step.id} step={step} />
      ))}
    </>
  );
};

// Main component props
interface WorkflowRunDetailsProps {
  execution: {
    id: string;
    status: string;
    startedAt: string;
    error?: string;
    flowVersion?: string;
    runType?: string;
  };
  nodes: Array<{
    id: string;
    name: string;
    icon?: string;
    status: string; 
    timestamp: string;
    message?: string;
    steps: Array<{
      id: string;
      step_name: string;
      status: string;
      startedAt?: string;
      completedAt?: string;
      error?: string;
      input?: any;
      output?: any;
    }>;
  }>;
  onBack: () => void;
  onExport?: () => void;
}

export const WorkflowRunDetails: React.FC<WorkflowRunDetailsProps> = ({
  execution,
  nodes,
  onBack,
  onExport
}) => {
  const formatTimestamp = (timestamp: string) => {
    return new Date(timestamp).toLocaleString('en-US', {
      month: '2-digit',  
      day: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    });
  };

  return (
    <div className="bg-white rounded-xl shadow-lg h-full flex flex-col">
      {/* Header with breadcrumbs and export */}
      <div className="flex items-center justify-between px-6 py-3 border-b border-gray-200">
        <div className="flex items-center gap-2">
          <button
            onClick={onBack}
            className="font-semibold text-gray-500 text-sm hover:text-gray-700 transition-colors"
          >
            Runs
          </button>
          <ChevronRight className="h-2.5 w-2.5 text-gray-300" />
          <div className="font-semibold text-purple-700 text-sm">
            {formatTimestamp(execution.startedAt)}
          </div>
        </div>
        
        {onExport && (
          <button
            onClick={onExport}
            className="flex items-center gap-1 px-3.5 py-2.5 rounded-lg border border-gray-200 hover:bg-gray-50 transition-colors"
          >
            <Download01 className="h-5 w-5 text-gray-500" />
            <span className="font-semibold text-gray-600 text-sm">Export</span>
          </button>
        )}
      </div>

      {/* Execution summary */}
      <div className="px-4 py-3 border-b border-gray-200">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-1">
            <span className="text-gray-500 text-sm">Status:</span>
            <StatusBadge status={execution.status} />
          </div>
          
          {execution.flowVersion && (
            <div className="flex items-center gap-2">
              <span className="text-gray-500 text-sm">Flow Version:</span>
              <span className="text-gray-900 text-sm">{execution.flowVersion}</span>
            </div>
          )}
          
          {execution.runType && (
            <div className="flex items-center gap-2">
              <span className="text-gray-500 text-sm">Run Type:</span>
              <span className="bg-blue-50 text-blue-700 px-2 py-0.5 rounded text-xs">
                {execution.runType}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Table header */}
      <div className="bg-white border-b border-gray-200">
        <div className="grid grid-cols-[385px_131px_267px_510px_145px] gap-0">
          <div className="px-6 py-3 border-r border-gray-200">
            <div className="font-semibold text-gray-500 text-xs leading-4.5">
              Node Name
            </div>
          </div>
          <div className="px-6 py-3 border-r border-gray-200">
            <div className="font-semibold text-gray-500 text-xs leading-4.5">
              Status
            </div>
          </div>
          <div className="px-6 py-3 border-r border-gray-200">
            <div className="font-semibold text-gray-500 text-xs leading-4.5">
              Log Date & Time
            </div>
          </div>
          <div className="px-6 py-3 border-r border-gray-200">
            <div className="font-semibold text-gray-500 text-xs leading-4.5">
              Message
            </div>
          </div>
          <div className="px-6 py-3">
            <div className="font-semibold text-gray-500 text-xs leading-4.5">
              Action
            </div>
          </div>
        </div>
      </div>

      {/* Scrollable content area */}
      <div className="flex-1 overflow-y-auto">
        {nodes.map((node) => (
          <NodeRow key={node.id} node={node} />
        ))}
      </div>
    </div>
  );
};
