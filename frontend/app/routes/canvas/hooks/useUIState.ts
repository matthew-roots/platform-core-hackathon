import { useState, useCallback } from "react";
import type { Node } from "@xyflow/react";
import type { NodeData } from "../lib/workflow-transformer";

export function useUIState() {
  // Panel and modal state
  const [isStepsLibraryOpen, setIsStepsLibraryOpen] = useState(false);
  const [isConfigurationModalOpen, setIsConfigurationModalOpen] = useState(false);
  const [selectedNodeForConfig, setSelectedNodeForConfig] = useState<Node<NodeData> | null>(null);

  // Panel toggle handlers
  const toggleStepsLibrary = useCallback(() => {
    setIsStepsLibraryOpen(prev => !prev);
  }, []);

  const closeStepsLibrary = useCallback(() => {
    setIsStepsLibraryOpen(false);
  }, []);

  const openStepsLibrary = useCallback(() => {
    setIsStepsLibraryOpen(true);
  }, []);

  // Configuration modal handlers
  const openConfigurationModal = useCallback((node: Node<NodeData>) => {
    setSelectedNodeForConfig(node);
    setIsConfigurationModalOpen(true);
  }, []);

  const closeConfigurationModal = useCallback(() => {
    setIsConfigurationModalOpen(false);
    setSelectedNodeForConfig(null);
  }, []);

  return {
    // State
    isStepsLibraryOpen,
    isConfigurationModalOpen,
    selectedNodeForConfig,
    
    // Actions
    toggleStepsLibrary,
    closeStepsLibrary,
    openStepsLibrary,
    openConfigurationModal,
    closeConfigurationModal,
  };
}
