import { useState } from "react";

interface OutputsPanelProps {
  outputs?: any; // This will be more specifically typed when outputs structure is defined
  stepName: string;
}

type OutputTab = "schema" | "json";

export function OutputsPanel({ outputs, stepName }: OutputsPanelProps) {
  const [activeTab, setActiveTab] = useState<OutputTab>("schema");
  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="p-4 border-b border-gray-200">
        <h3 className="text-sm font-medium text-gray-900 uppercase tracking-wide">
          OUTPUTS
        </h3>
      </div>

      {/* Tab Navigation */}
      <div className="border-b border-gray-200">
        <nav className="flex space-x-8 px-4" aria-label="Tabs">
          <button
            type="button"
            onClick={() => setActiveTab("schema")}
            className={`py-3 px-1 border-b-2 font-medium text-sm ${
              activeTab === "schema"
                ? "border-blue-500 text-blue-600"
                : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
            }`}
          >
            Schema
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("json")}
            className={`py-3 px-1 border-b-2 font-medium text-sm ${
              activeTab === "json"
                ? "border-blue-500 text-blue-600"
                : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
            }`}
          >
            JSON
          </button>
        </nav>
      </div>

      {/* Output Content */}
      <div className="flex-1 overflow-y-auto p-4">
        {activeTab === "schema" ? (
          <div className="bg-gray-50 rounded-lg p-4">
            <div className="font-mono text-sm text-gray-800">
              <div className="mb-2 text-gray-600 font-medium">
                Response Schema:
              </div>
              <div className="space-y-2">
                <div className="flex items-center space-x-2">
                  <span className="text-blue-600 font-medium">parameters</span>
                  <span className="text-gray-500">object</span>
                  <span className="text-xs text-gray-400 bg-gray-200 px-2 py-1 rounded">
                    optional
                  </span>
                </div>
                <div className="flex items-center space-x-2">
                  <span className="text-blue-600 font-medium">headers</span>
                  <span className="text-gray-500">object</span>
                  <span className="text-xs text-gray-400 bg-gray-200 px-2 py-1 rounded">
                    optional
                  </span>
                </div>
                <div className="flex items-center space-x-2">
                  <span className="text-blue-600 font-medium">body</span>
                  <span className="text-gray-500">object</span>
                  <span className="text-xs text-gray-400 bg-gray-200 px-2 py-1 rounded">
                    optional
                  </span>
                </div>
                <div className="flex items-center space-x-2">
                  <span className="text-blue-600 font-medium">metadata</span>
                  <span className="text-gray-500">object</span>
                  <span className="text-xs text-green-600 bg-green-100 px-2 py-1 rounded">
                    required
                  </span>
                </div>
                <div className="ml-4 space-y-1 text-sm">
                  <div className="flex items-center space-x-2">
                    <span className="text-blue-600">timestamp</span>
                    <span className="text-gray-500">string (ISO 8601)</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className="text-blue-600">requestId</span>
                    <span className="text-gray-500">string</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className="text-blue-600">method</span>
                    <span className="text-gray-500">string</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className="text-blue-600">url</span>
                    <span className="text-gray-500">string (URL)</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-gray-50 rounded-lg p-4">
            <div className="font-mono text-sm text-gray-800">
              <div className="mb-2">Response: {`{`}</div>
              <div className="ml-4 space-y-1">
                <div>
                  <span className="text-blue-600">"parameters"</span>: {`{},`}
                </div>
                <div>
                  <span className="text-blue-600">"headers"</span>: {`{},`}
                </div>
                <div>
                  <span className="text-blue-600">"body"</span>: {`{},`}
                </div>
                <div>
                  <span className="text-blue-600">"metadata"</span>: {`{`}
                </div>
                <div className="ml-4 space-y-1">
                  <div>
                    <span className="text-blue-600">"timestamp"</span>:{" "}
                    <span className="text-green-600">
                      "2024-01-15T10:30:007"
                    </span>
                    ,
                  </div>
                  <div>
                    <span className="text-blue-600">"requestId"</span>:{" "}
                    <span className="text-green-600">"req_abc123456"</span>,
                  </div>
                  <div>
                    <span className="text-blue-600">"method"</span>:{" "}
                    <span className="text-green-600">"POST"</span>,
                  </div>
                  <div>
                    <span className="text-blue-600">"url"</span>:{" "}
                    <span className="text-green-600">
                      "https://webhook.example.com/trigger"
                    </span>
                  </div>
                </div>
                <div className="ml-4">{`}`}</div>
              </div>
              <div>{`}`}</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
