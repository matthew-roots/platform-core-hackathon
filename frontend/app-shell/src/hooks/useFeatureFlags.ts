import { useFlags } from "launchdarkly-react-client-sdk";

/**
 * Custom hook to access all feature flags from LaunchDarkly
 *
 * This is a simple wrapper around LaunchDarkly's useFlags hook
 * for consistent usage across the application.
 *
 * @returns All feature flags as key-value pairs
 */
export const useFeatureFlags = () => {
  return useFlags();
};

/**
 * Custom hook to access a specific feature flag with a default value
 *
 * @param flagKey - The feature flag key
 * @param defaultValue - Default value if flag is not found
 * @returns The feature flag value or default
 */
export const useFeatureFlag = (
  flagKey: string,
  defaultValue: boolean = false,
): boolean => {
  const flags = useFlags();
  return flags[flagKey] ?? defaultValue;
};
