import React, { ReactNode } from "react";
import { LDProvider } from "launchdarkly-react-client-sdk";

interface FeatureFlagProviderProps {
  children: ReactNode;
}

/**
 * FeatureFlagProvider - LaunchDarkly integration
 *
 * Simple wrapper around LaunchDarkly's LDProvider.
 * Use LaunchDarkly's built-in hooks (useFlags, useLDClient) to access feature flags.
 */
export const FeatureFlagProvider: React.FC<FeatureFlagProviderProps> = ({
  children,
}) => {
  const clientSideId = import.meta.env.VITE_LAUNCHDARKLY_CLIENT_ID || "";

  const user = {
    key: "anonymous-user", // This would be the actual user ID in production
    anonymous: true,
  };

  return (
    <LDProvider clientSideID={clientSideId} user={user}>
      {children}
    </LDProvider>
  );
};

export default FeatureFlagProvider;
