/**
 * Custom hook to access all feature flags from LaunchDarkly
 *
 * This is a simple wrapper around LaunchDarkly's useFlags hook
 * for consistent usage across the application.
 *
 * @returns All feature flags as key-value pairs
 */
export declare const useFeatureFlags: () => import("launchdarkly-js-sdk-common").LDFlagSet;
/**
 * Custom hook to access a specific feature flag with a default value
 *
 * @param flagKey - The feature flag key
 * @param defaultValue - Default value if flag is not found
 * @returns The feature flag value or default
 */
export declare const useFeatureFlag: (flagKey: string, defaultValue?: boolean) => boolean;
