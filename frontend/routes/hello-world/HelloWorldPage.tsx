import React from "react";
import {
  useGlobalContext,
  useFeatureFlags,
  useFeatureFlagsLoaded,
} from "@roots-ai/platform-app-shell";

export const HelloWorldPage: React.FC = () => {
  const { state, dispatch } = useGlobalContext();
  const featureFlags = useFeatureFlags();

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="page-header">
        <h1 className="page-title">👋 Hello World</h1>
        <p className="page-subtitle">
          Welcome to the Roots Platform! This page demonstrates the
          micro-frontend architecture.
        </p>
      </div>

      {/* Feature Flags Demo */}
      <div className="bg-white p-6 rounded-lg shadow-md">
        <h3 className="text-lg font-semibold mb-4">🚩 Feature Flags</h3>
        <div className="space-y-2 text-sm">
          {Object.entries(featureFlags).length > 0 ? (
            Object.entries(featureFlags).map(([flag, enabled]) => (
              <p key={flag}>
                <strong>{flag}:</strong>{" "}
                {enabled ? "✅ Enabled" : "❌ Disabled"}
              </p>
            ))
          ) : (
            <p>No feature flags configured in LaunchDarkly</p>
          )}
        </div>
      </div>

      {/* Architecture Information */}
      <div className="bg-blue-50 p-6 rounded-lg">
        <h3 className="text-lg font-semibold mb-4">🏗️ Architecture Overview</h3>
        <div className="space-y-4 text-sm">
          <div>
            <h4 className="font-medium">Micro-Frontend Approach:</h4>
            <ul className="list-disc list-inside mt-2 space-y-1 text-gray-700">
              <li>
                This page is defined in{" "}
                <code>frontend/routes/hello-world/</code>
              </li>
              <li>It uses the app-shell's layout and global context</li>
              <li>
                Individual services will have their own routes in{" "}
                <code>services/[service]/frontend/</code>
              </li>
              <li>All routing is centralized in the app-shell's AppRouter</li>
            </ul>
          </div>

          <div>
            <h4 className="font-medium">Key Features:</h4>
            <ul className="list-disc list-inside mt-2 space-y-1 text-gray-700">
              <li>Feature flag integration with LaunchDarkly</li>
              <li>Global state management with React Context</li>
              <li>URL state management via React Router</li>
              <li>Consistent layouts and components</li>
              <li>TypeScript throughout</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};

export default HelloWorldPage;
