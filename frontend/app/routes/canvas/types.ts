// Types for the workflow canvas editor

export interface NodeTemplate {
    id: string;
    title: string;
    description: string;
    icon: string;
    type: string;
    category: string;
}

export interface NodeCategory {
    id: string;
    title: string;
    icon: string;
    nodes: NodeTemplate[];
}

// Extended types for workflow-specific functionality
export interface WorkflowStep extends NodeTemplate {
    schema: any;
    controlFlow: string | null;
}
