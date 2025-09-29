/**
 * Global State Provider
 * Provides the global event bus machine to the entire application
 */

import React, { createContext, useContext, useMemo } from "react";
import { useMachine, useSelector } from "@xstate/react";
import { globalEventBusMachine } from "./globalEventBusMachine";
import type { GlobalContext, GlobalEvent } from "./types";

// Context for the global state machine
const GlobalStateContext = createContext<{
  state: any;
  send: (event: GlobalEvent) => void;
  context: GlobalContext;
} | null>(null);

// Provider component
interface GlobalStateProviderProps {
  children: React.ReactNode;
  initialSession?: {
    userId: string;
    organizationId: string;
    workflowId?: string;
    permissions?: string[];
  };
}

export function GlobalStateProvider({
  children,
  initialSession,
}: GlobalStateProviderProps) {
  const [state, send] = useMachine(globalEventBusMachine, {
    input: initialSession
      ? {
          session: {
            userId: initialSession.userId,
            organizationId: initialSession.organizationId,
            workflowId: initialSession.workflowId || null,
            permissions: initialSession.permissions || [],
          },
        }
      : undefined,
  });

  // Initialize session if provided, or default session if not
  React.useEffect(() => {
    if (state.matches("initializing")) {
      if (initialSession) {
        send({
          type: "SESSION.INITIALIZE",
          session: {
            userId: initialSession.userId,
            organizationId: initialSession.organizationId,
            workflowId: initialSession.workflowId || null,
            permissions: initialSession.permissions || [],
          },
        });
      } else {
        send({
          type: "SESSION.INITIALIZE",
          session: {
            userId: "default-user",
            organizationId: "default-organization",
            workflowId: null,
            permissions: [],
          },
        });
      }
    }
  }, [initialSession, state, send]);

  const contextValue = useMemo(
    () => ({
      state,
      send,
      context: state.context,
    }),
    [state, send],
  );

  return (
    <GlobalStateContext.Provider value={contextValue}>
      {children}
    </GlobalStateContext.Provider>
  );
}

// Hook to use global state
export function useGlobalState() {
  const context = useContext(GlobalStateContext);
  if (!context) {
    throw new Error("useGlobalState must be used within a GlobalStateProvider");
  }
  return context;
}

// Specialized hooks for different parts of the state
export function useCanvasState() {
  const { context, send } = useGlobalState();

  return {
    nodes: context.canvas.nodes,
    edges: context.canvas.edges,
    selectedNodeIds: context.canvas.selectedNodeIds,
    selectedEdgeIds: context.canvas.selectedEdgeIds,
    viewport: context.canvas.viewport,
    isReadOnly: context.canvas.isReadOnly,

    // Actions
    updateNodes: (nodes: any[]) => send({ type: "CANVAS.NODES.UPDATE", nodes }),
    updateEdges: (edges: any[]) => send({ type: "CANVAS.EDGES.UPDATE", edges }),
    addNode: (
      nodeType: string,
      position?: { x: number; y: number },
      data?: any,
    ) => send({ type: "CANVAS.NODE.ADD", nodeType, position, data }),
    deleteNodes: (nodeIds: string[]) =>
      send({ type: "CANVAS.NODE.DELETE", nodeIds }),
    selectNodes: (nodeIds: string[]) =>
      send({ type: "CANVAS.NODE.SELECT", nodeIds }),
    updateNode: (nodeId: string, data: any) =>
      send({ type: "CANVAS.NODE.UPDATE", nodeId, data }),
    clearCanvas: () => send({ type: "CANVAS.CLEAR" }),
  };
}

export function useChatState() {
  const { context, send } = useGlobalState();

  return {
    isOpen: context.chat.isOpen,
    messages: context.chat.messages,
    currentInput: context.chat.currentInput,
    isStreaming: context.chat.isStreaming,
    connectionStatus: context.chat.connectionStatus,
    sessionId: context.chat.sessionId,

    // Actions
    openChat: () => send({ type: "CHAT.OPEN" }),
    closeChat: () => send({ type: "CHAT.CLOSE" }),
    sendMessage: (message: string) =>
      send({ type: "CHAT.MESSAGE.SEND", message }),
    updateInput: (input: string) => send({ type: "CHAT.INPUT.CHANGE", input }),
  };
}

export function useUIState() {
  const { context, send } = useGlobalState();

  return {
    modals: context.ui.modals,
    panels: context.ui.panels,
    notifications: context.ui.notifications,

    // Modal actions
    openConfigurationModal: (nodeId?: string) =>
      send({ type: "UI.MODAL.CONFIGURATION.OPEN", nodeId }),
    closeConfigurationModal: () =>
      send({ type: "UI.MODAL.CONFIGURATION.CLOSE" }),
    toggleStepLibrary: () => send({ type: "UI.MODAL.STEP_LIBRARY.TOGGLE" }),
    openSettings: () => send({ type: "UI.MODAL.SETTINGS.OPEN" }),
    closeSettings: () => send({ type: "UI.MODAL.SETTINGS.CLOSE" }),

    // Panel actions
    openChatPanel: () => send({ type: "CHAT.OPEN" }),
    closeChatPanel: () => send({ type: "CHAT.CLOSE" }),
    resizeChatPanel: (width: number) =>
      send({ type: "UI.PANEL.CHAT.RESIZE", width }),
    togglePropertiesPanel: () => send({ type: "UI.PANEL.PROPERTIES.TOGGLE" }),
    resizePropertiesPanel: (width: number) =>
      send({ type: "UI.PANEL.PROPERTIES.RESIZE", width }),

    // Notification actions
    addNotification: (notification: any) =>
      send({ type: "UI.NOTIFICATION.ADD", notification }),
    removeNotification: (notificationId: string) =>
      send({ type: "UI.NOTIFICATION.REMOVE", notificationId }),
    clearNotifications: () => send({ type: "UI.NOTIFICATION.CLEAR" }),
  };
}

export function useHistoryState() {
  const { context, send } = useGlobalState();

  return {
    undoStack: context.history.undoStack,
    redoStack: context.history.redoStack,
    canUndo: context.history.undoStack.length > 0,
    canRedo: context.history.redoStack.length > 0,

    // Actions
    undo: () => send({ type: "HISTORY.UNDO" }),
    redo: () => send({ type: "HISTORY.REDO" }),
    clearHistory: () => send({ type: "HISTORY.CLEAR" }),
  };
}

export function useSessionState() {
  const { context, send } = useGlobalState();

  return {
    userId: context.session.userId,
    organizationId: context.session.organizationId,
    workflowId: context.session.workflowId,
    permissions: context.session.permissions,

    // Actions
    changeWorkflow: (workflowId: string) =>
      send({ type: "SESSION.WORKFLOW.CHANGE", workflowId }),
    updatePermissions: (permissions: string[]) =>
      send({ type: "SESSION.PERMISSIONS.UPDATE", permissions }),
  };
}

export function useGlobalSettings() {
  const { context, send } = useGlobalState();

  return {
    settings: context.globalSettings,

    // Actions
    updateSettings: (settings: any) =>
      send({ type: "SETTINGS.UPDATE", settings }),
    saveSettings: () => send({ type: "SETTINGS.SAVE" }),
    loadSettings: () => send({ type: "SETTINGS.LOAD" }),
  };
}

// Selector hook for optimized subscriptions
export function useGlobalStateSelector<T>(
  selector: (context: GlobalContext) => T,
): T {
  const { state } = useGlobalState();
  return useSelector(state, (state: any) => selector(state.context));
}

// Event dispatcher hook
export function useEventDispatcher() {
  const { send } = useGlobalState();

  return {
    dispatch: send,

    // Convenience methods
    dispatchCanvasEvent: (event: any) => send(event),
    dispatchChatEvent: (event: any) => send(event),
    dispatchUIEvent: (event: any) => send(event),
    dispatchHistoryEvent: (event: any) => send(event),
  };
}
