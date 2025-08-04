import React from "react";
import { useGlobalContext } from "../app-shell/src/context/GlobalContext";

/**
 * useFeatureFlag - Hook for consuming feature flags
 *
 * @param flagName - The name of the feature flag
 * @param defaultValue - Default value if flag is not found
 * @returns boolean indicating if the feature is enabled
 */
export const useFeatureFlag = (
  flagName: string,
  defaultValue: boolean = false,
): boolean => {
  const { state } = useGlobalContext();
  return state.featureFlags[flagName] ?? defaultValue;
};

/**
 * usePageTitle - Hook for managing page titles
 *
 * @param title - The page title to set
 */
export const usePageTitle = (title: string) => {
  React.useEffect(() => {
    const previousTitle = document.title;
    document.title = `${title} | Roots Platform`;

    return () => {
      document.title = previousTitle;
    };
  }, [title]);
};

/**
 * useLocalStorage - Hook for managing localStorage with TypeScript safety
 *
 * @param key - The localStorage key
 * @param initialValue - Initial value if key doesn't exist
 * @returns [value, setValue] tuple
 */
export const useLocalStorage = <T>(
  key: string,
  initialValue: T,
): [T, (value: T) => void] => {
  const [storedValue, setStoredValue] = React.useState<T>(() => {
    try {
      const item = window.localStorage.getItem(key);
      return item ? JSON.parse(item) : initialValue;
    } catch (error) {
      console.error(`Error reading localStorage key "${key}":`, error);
      return initialValue;
    }
  });

  const setValue = (value: T) => {
    try {
      setStoredValue(value);
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      console.error(`Error setting localStorage key "${key}":`, error);
    }
  };

  return [storedValue, setValue];
};

export default {
  useFeatureFlag,
  usePageTitle,
  useLocalStorage,
};
