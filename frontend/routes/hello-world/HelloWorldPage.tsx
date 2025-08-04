import React from "react";
import { useFeatureFlags } from "@roots-ai/platform-app-shell";

export const HelloWorldPage: React.FC = () => {
  const featureFlags = useFeatureFlags();

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">👋 Hello World</h1>
        <p className="page-subtitle">
          Welcome to the Roots Platform! This page demonstrates the
          micro-frontend architecture.
        </p>
      </div>

      <div>
        <h3>🚩 Feature Flags</h3>
        <div>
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
      <div>
        <h3>🏗️ Architecture Overview</h3>
        <div>
          <div>
            <h4>Micro-Frontend Approach:</h4>
            <ul>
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
            <h4>Key Features:</h4>
            <ul>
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
