import React, { useState, useRef, useCallback } from "react";
import {
  X,
  SearchLg,
  ChevronRight,
  ChevronDown,
  Plus,
} from "@untitledui/icons";
import {
  useFlowVariables,
  useCreateConfiguration,
  useUpsertSecretVariable,
} from "../../../../queries/variables";

const VariableIcon = () => (
  <div className="w-4 h-4 bg-blue-600 rounded flex items-center justify-center">
    <span className="text-white text-xs font-mono">x</span>
  </div>
);

const KeyIcon = () => (
  <div className="w-4 h-4 bg-purple-600 rounded flex items-center justify-center">
    <span className="text-white text-xs">🔑</span>
  </div>
);

interface DragPosition {
  x: number;
  y: number;
}

interface VariablesPanelProps {
  configurationId?: string;
  environmentId?: string; // Will be hardcoded for now
  onClose?: () => void;
  onConfigurationCreated?: (configurationId: string) => void;
  initialPosition?: DragPosition; // Allow parent to specify initial position
}

export function VariablesPanel({
  configurationId = "019986d5-4091-72c0-ad7f-e0feffe87ee4",
  environmentId = "01998691-78be-7a26-ac0f-77fe19898320",
  onClose,
  initialPosition = { x: 80, y: 250 },
}: VariablesPanelProps) {
  // API hooks

  console.log("environmentId", environmentId);

  const { configuration, secrets, isLoading, error } = useFlowVariables({
    configurationId,
    environmentId,
    includeSecrets: true,
  });
  const createConfigMutation = useCreateConfiguration();
  const createSecretMutation = useUpsertSecretVariable();

  // Creation handlers
  const handleCreateLocal = () => {
    const key = prompt("Enter variable name:");
    const value = prompt("Enter variable value:");

    if (key && value && configurationId) {
      createConfigMutation.mutate({
        configurationId,
        key,
        value,
        description: `Local variable for configuration ${configurationId}`,
      });
    }
  };

  const handleCreateSecret = () => {
    const key = prompt("Enter secret name:");
    const value = prompt("Enter secret value:");

    if (key && value && environmentId) {
      createSecretMutation.mutate({
        environmentId,
        key,
        value,
        scope: "global", // Simplified since we don't have flowId context
      });
    }
  };
  // Use initial position from props, defaulting to right of the side toolbar
  const [position, setPosition] = useState<DragPosition>(initialPosition);
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [searchQuery, setSearchQuery] = useState("");
  const [isLocalsExpanded, setIsLocalsExpanded] = useState(true);
  const [isSecretsExpanded, setIsSecretsExpanded] = useState(true);

  const panelRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);

  // Drag functionality
  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (!headerRef.current?.contains(e.target as Node)) return;

      setIsDragging(true);
      setDragOffset({
        x: e.clientX - position.x,
        y: e.clientY - position.y,
      });
    },
    [position],
  );

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!isDragging) return;

      setPosition({
        x: e.clientX - dragOffset.x,
        y: e.clientY - dragOffset.y,
      });
    },
    [isDragging, dragOffset],
  );

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  React.useEffect(() => {
    if (isDragging) {
      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
      return () => {
        document.removeEventListener("mousemove", handleMouseMove);
        document.removeEventListener("mouseup", handleMouseUp);
      };
    }
  }, [isDragging, handleMouseMove, handleMouseUp]);

  // Filter variables and secrets based on search
  // Extract local variables from configuration (assuming they're stored as key-value pairs)
  const localVariables = configuration?.variables || configuration?.data || [];
  const filteredLocals = (
    Array.isArray(localVariables) ? localVariables : []
  ).filter(
    (variable: any) =>
      (variable.key?.toLowerCase() || "").includes(searchQuery.toLowerCase()) ||
      (variable.value?.toLowerCase() || "").includes(
        searchQuery.toLowerCase(),
      ) ||
      (variable.description?.toLowerCase() || "").includes(
        searchQuery.toLowerCase(),
      ),
  );

  const filteredSecrets = (secrets?.data || secrets || []).filter(
    (secret: any) =>
      (secret.key?.toLowerCase() || "").includes(searchQuery.toLowerCase()) ||
      (secret.description?.toLowerCase() || "").includes(
        searchQuery.toLowerCase(),
      ),
  );

  // Variables panel is for display/management only - drag & drop handled in InputsPanel

  return (
    <div
      ref={panelRef}
      className="fixed bg-white border border-gray-200 rounded-lg shadow-lg z-50 w-80 max-h-96 flex flex-col"
      style={{
        left: position.x,
        top: position.y,
        cursor: isDragging ? "grabbing" : "auto",
        // Ensure panel stays visible and doesn't go off-screen
        maxWidth: "calc(100vw - 100px)",
        maxHeight: "calc(100vh - 120px)",
      }}
      onMouseDown={handleMouseDown}
    >
      {/* Header */}
      <div
        ref={headerRef}
        className="flex items-center justify-between p-4 border-b border-gray-200 cursor-grab active:cursor-grabbing"
      >
        <div className="flex items-center gap-2">
          <VariableIcon />
          <span className="font-medium text-gray-700 text-sm">Variables</span>
        </div>
        {onClose && (
          <button onClick={onClose} className="p-1 hover:bg-gray-100 rounded">
            <X className="w-4 h-4 text-gray-500" />
          </button>
        )}
      </div>

      {/* Search */}
      <div className="p-4 pb-2">
        <div className="relative">
          <SearchLg className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search variables"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-gray-50 border-0 rounded-2xl text-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 pt-2 space-y-3">
        {/* Loading State */}
        {isLoading && (
          <div className="text-center py-8">
            <div className="text-sm text-gray-500">Loading variables...</div>
          </div>
        )}

        {error && (
          <div className="mx-4 mb-2 p-2 bg-yellow-50 border border-yellow-200 rounded-lg">
            <div className="text-xs text-yellow-700">API failed</div>
            <div className="text-xs text-yellow-600 mt-1">{error.message}</div>
          </div>
        )}

        {/* Content - only show when not loading and no error */}
        {!isLoading && !error && (
          <>
            {/* Local Variables Section */}
            <div>
              <div className="flex items-center justify-between">
                <button
                  onClick={() => setIsLocalsExpanded(!isLocalsExpanded)}
                  className="flex items-center gap-2 flex-1 text-left hover:bg-gray-50 p-2 rounded"
                >
                  {isLocalsExpanded ? (
                    <ChevronDown className="w-4 h-4 text-gray-500" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-gray-500" />
                  )}
                  <VariableIcon />
                  <span className="text-sm font-medium text-gray-700">
                    Locals
                  </span>
                  <span className="text-xs text-gray-500">
                    ({filteredLocals.length})
                  </span>
                </button>
                <button
                  onClick={handleCreateLocal}
                  className="p-1 hover:bg-gray-100 rounded text-gray-500 hover:text-gray-700"
                  title="Add local variable"
                  disabled={createConfigMutation.isPending}
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {isLocalsExpanded && (
                <div className="ml-6 mt-2 space-y-1">
                  {filteredLocals.length === 0 ? (
                    <div className="text-xs text-gray-400 py-2">
                      No local variables
                    </div>
                  ) : (
                    filteredLocals.map((variable: any) => (
                      <div
                        key={variable.id || variable.key}
                        className="flex items-center justify-between p-2 hover:bg-gray-50 rounded group"
                      >
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium text-gray-900 truncate">
                            {variable.key || variable.name || "Unnamed"}
                          </div>
                          <div className="text-xs text-gray-500 truncate">
                            {variable.value || "No value"}
                          </div>
                        </div>
                        <div className="text-xs text-gray-400">
                          {variable.type || "string"}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Secrets Section */}
            <div>
              <div className="flex items-center justify-between">
                <button
                  onClick={() => setIsSecretsExpanded(!isSecretsExpanded)}
                  className="flex items-center gap-2 flex-1 text-left hover:bg-gray-50 p-2 rounded"
                >
                  {isSecretsExpanded ? (
                    <ChevronDown className="w-4 h-4 text-gray-500" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-gray-500" />
                  )}
                  <KeyIcon />
                  <span className="text-sm font-medium text-gray-700">
                    Secrets
                  </span>
                  <span className="text-xs text-gray-500">
                    ({filteredSecrets.length})
                  </span>
                </button>
                <button
                  onClick={handleCreateSecret}
                  className="p-1 hover:bg-gray-100 rounded text-gray-500 hover:text-gray-700"
                  title="Add secret"
                  disabled={createSecretMutation.isPending}
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {isSecretsExpanded && (
                <div className="ml-6 mt-2 space-y-1">
                  {filteredSecrets.length === 0 ? (
                    <div className="text-xs text-gray-400 py-2">No secrets</div>
                  ) : (
                    filteredSecrets.map((secret: any) => (
                      <div
                        key={secret.id || secret.key}
                        className="flex items-center justify-between p-2 hover:bg-gray-50 rounded group"
                      >
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium text-gray-900 truncate">
                            {secret.key || secret.name || "Unnamed Secret"}
                          </div>
                          <div className="text-xs text-gray-500 font-mono truncate">
                            *****
                          </div>
                        </div>
                        <div className="text-xs text-gray-400">secret</div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
