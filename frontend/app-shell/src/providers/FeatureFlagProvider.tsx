import React, { ReactNode, useEffect, createContext, useContext } from "react";
import { LDProvider, useLDClient } from "launchdarkly-react-client-sdk";
import { useGlobalContext } from "../context/GlobalContext";

interface FeatureFlagProviderProps {
  children: ReactNode;
}

// Mock context for development when LaunchDarkly is not configured
const MockLDContext = createContext({
  variation: (flagKey: string, defaultValue: any) => defaultValue,
});

const MockFeatureFlagProvider: React.FC<FeatureFlagProviderProps> = ({
  children,
}) => {
  return (
    <MockLDContext.Provider
      value={{
        variation: (flagKey: string, defaultValue: any) => {
          // Return some mock values for common flags
          const mockFlags: Record<string, any> = {
            "show-advanced-features": true,
            "new-ui-enabled": false,
            "beta-feature": true,
          };
          return mockFlags[flagKey] ?? defaultValue;
        },
      }}
    >
      {children}
    </MockLDContext.Provider>
  );
};

interface FeatureFlagProviderProps {
  children: ReactNode;
}

/**
 * FeatureFlagProvider - LaunchDarkly integration
 *
 * Features:
 * - Initialize LaunchDarkly client
 * - Sync feature flags with global state
 * - Handle client-side flag evaluation
 * - Provide hooks for flag consumption
 */
export const FeatureFlagProvider: React.FC<FeatureFlagProviderProps> = ({
  children,
}) => {
  // Get the client-side ID from environment variables
  const clientSideId = import.meta.env.VITE_LAUNCHDARKLY_CLIENT_ID;

  // If no valid client ID is provided, use a mock provider for development
  if (!clientSideId || clientSideId === "placeholder-client-id") {
    console.warn(
      "LaunchDarkly client ID not configured. Using mock feature flags for development.",
    );
    return <MockFeatureFlagProvider>{children}</MockFeatureFlagProvider>;
  }

  const user = {
    key: "anonymous-user", // This would be the actual user ID
    anonymous: true,
  };

  return (
    <LDProvider clientSideID={clientSideId} user={user}>
      <FeatureFlagSync>{children}</FeatureFlagSync>
    </LDProvider>
  );
};

/**
 * FeatureFlagSync - Syncs LaunchDarkly flags with global state
 */
const FeatureFlagSync: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { dispatch } = useGlobalContext();
  const ldClient = useLDClient();

  useEffect(() => {
    if (!ldClient) return;

    // Get all flags and sync to global state
    const syncFlags = async () => {
      try {
        const allFlags = ldClient.allFlags();
        dispatch({ type: "SET_FEATURE_FLAGS", payload: allFlags });
      } catch (error) {
        console.error("Error syncing feature flags:", error);
        // Set default flags in case of error
        dispatch({
          type: "SET_FEATURE_FLAGS",
          payload: {
            "new-ui-enabled": false,
            "advanced-permissions": false,
            "beta-features": false,
          },
        });
      }
    };

    syncFlags();

    // Listen for flag changes
    const handleFlagChange = () => {
      syncFlags();
    };

    ldClient.on("change", handleFlagChange);

    return () => {
      ldClient.off("change", handleFlagChange);
    };
  }, [ldClient, dispatch]);

  return <>{children}</>;
};

export default FeatureFlagProvider;
