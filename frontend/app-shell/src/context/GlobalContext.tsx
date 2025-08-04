import React, { createContext, useContext, useReducer, ReactNode } from "react";

// Define the global state shape
export interface GlobalState {
  user: {
    id: string | null;
    email: string | null;
    tenantId: string | null;
    permissions: string[];
  };
  ui: {
    sidebarCollapsed: boolean;
    theme: "light" | "dark";
    loading: boolean;
  };
  featureFlags: Record<string, boolean>;
}

// Define action types
export type GlobalAction =
  | { type: "SET_USER"; payload: Partial<GlobalState["user"]> }
  | { type: "SET_UI"; payload: Partial<GlobalState["ui"]> }
  | { type: "SET_FEATURE_FLAGS"; payload: Record<string, boolean> }
  | { type: "TOGGLE_SIDEBAR" }
  | { type: "SET_LOADING"; payload: boolean }
  | { type: "RESET" };

// Initial state
const initialState: GlobalState = {
  user: {
    id: null,
    email: null,
    tenantId: null,
    permissions: [],
  },
  ui: {
    sidebarCollapsed: false,
    theme: "light",
    loading: false,
  },
  featureFlags: {},
};

// Global reducer
const globalReducer = (
  state: GlobalState,
  action: GlobalAction,
): GlobalState => {
  switch (action.type) {
    case "SET_USER":
      return {
        ...state,
        user: { ...state.user, ...action.payload },
      };
    case "SET_UI":
      return {
        ...state,
        ui: { ...state.ui, ...action.payload },
      };
    case "SET_FEATURE_FLAGS":
      return {
        ...state,
        featureFlags: action.payload,
      };
    case "TOGGLE_SIDEBAR":
      return {
        ...state,
        ui: { ...state.ui, sidebarCollapsed: !state.ui.sidebarCollapsed },
      };
    case "SET_LOADING":
      return {
        ...state,
        ui: { ...state.ui, loading: action.payload },
      };
    case "RESET":
      return initialState;
    default:
      return state;
  }
};

// Context type
interface GlobalContextType {
  state: GlobalState;
  dispatch: React.Dispatch<GlobalAction>;
}

// Create context
const GlobalContext = createContext<GlobalContextType | undefined>(undefined);

// Provider component
interface GlobalContextProviderProps {
  children: ReactNode;
}

export const GlobalContextProvider: React.FC<GlobalContextProviderProps> = ({
  children,
}) => {
  const [state, dispatch] = useReducer(globalReducer, initialState);

  return (
    <GlobalContext.Provider value={{ state, dispatch }}>
      {children}
    </GlobalContext.Provider>
  );
};

// Custom hook to use global context
export const useGlobalContext = () => {
  const context = useContext(GlobalContext);
  if (context === undefined) {
    throw new Error(
      "useGlobalContext must be used within a GlobalContextProvider",
    );
  }
  return context;
};

export default GlobalContext;
