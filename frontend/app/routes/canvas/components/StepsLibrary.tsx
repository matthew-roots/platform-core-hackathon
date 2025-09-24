import React, { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Plus,
  Menu01,
  Settings01,
  File01,
  Globe01,
  GitBranch01,
  Zap,
  Database01,
  Upload01,
  Copy01,
  RefreshCcw01,
  HelpCircle,
  Repeat01,
  PauseSquare,
  Shield01,
  Heart,
  CreditCard01,
  Mail01,
  Clock,
} from "@untitledui/icons";
import { getNodesByCategory } from "../lib/nodeRegistry";

// Get category icon based on category name
const getCategoryIcon = (categoryKey: string): string => {
  switch (categoryKey) {
    case "triggers":
      return "Zap";
    case "processing":
      return "Database01";
    case "logic":
      return "GitBranch01";
    case "actions":
      return "Upload01";
    case "execution":
      return "Settings01";
    default:
      return "FileText";
  }
};

// Get category display name based on category key
const getCategoryDisplayName = (categoryKey: string): string => {
  switch (categoryKey) {
    case "triggers":
      return "Triggers";
    case "processing":
      return "Document Processing";
    case "logic":
      return "Logic";
    case "actions":
      return "Actions";
    case "execution":
      return "Execution";
    default:
      return categoryKey.charAt(0).toUpperCase() + categoryKey.slice(1);
  }
};

// Icon mapping function to get the actual icon component
const getIconComponent = (iconName: string) => {
  const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
    upload: Upload01,
    brain: Settings01, // Using Settings01 as substitute for brain/AI
    branch: GitBranch01,
    "upload-cloud": Upload01,
    extract: Copy01, // Using Copy01 as substitute for extract
    Zap,
    Database01,
    GitBranch01,
    FileText: File01,
    Mail01,
    Clock,
    Webhook: Upload01, // Using Upload01 as substitute for Webhook
    Upload01,
    RefreshCcw01,
    FileCode01: File01,
    HelpCircle,
    Shuffle01: Copy01,
    Repeat01,
    PauseCircle: PauseSquare,
    Shield01,
    ScanLine: File01,
    ClipboardList: Copy01,
    Brain01: Settings01,
    Heart,
    Receipt: CreditCard01,
    Cpu: Settings01,
    ScanText: File01,
    Globe: Globe01,
    GitFork: GitBranch01,
  };

  return iconMap[iconName] || Plus; // Default fallback icon
};

interface StepsLibraryProps {
  onAddNode: (nodeType: string) => void;
  isOpen?: boolean;
  onToggle?: () => void;
}

export function StepsLibrary({
  onAddNode,
  isOpen = true,
  onToggle,
}: StepsLibraryProps) {
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(
    new Set(["triggers", "processing", "logic", "actions", "execution"]), // Start with all categories expanded
  );
  const [searchQuery, setSearchQuery] = useState("");

  const nodesByCategory = getNodesByCategory();

  const toggleCategory = (categoryId: string) => {
    const newExpanded = new Set(expandedCategories);
    if (newExpanded.has(categoryId)) {
      newExpanded.delete(categoryId);
    } else {
      newExpanded.add(categoryId);
    }
    setExpandedCategories(newExpanded);
  };

  const filteredCategories = Object.entries(nodesByCategory)
    .map(([category, nodes]) => ({
      id: category,
      title: getCategoryDisplayName(category),
      nodes: nodes.filter(
        ({ type, definition }) =>
          definition.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          type.toLowerCase().includes(searchQuery.toLowerCase()),
      ),
    }))
    .filter((category) => category.nodes.length > 0);

  // Helper function to get display names for categories (moved above as getCategoryDisplayName)
  // Remove the duplicate function definition below

  if (!isOpen) {
    return (
      <div
        className="fixed top-16 left-0 bg-white border-r-2 border-gray-200 z-40 flex flex-col items-center w-16"
        style={{ height: "calc(100vh - 4rem)" }}
      >
        {onToggle && (
          <button
            onClick={onToggle}
            className="p-2 hover:bg-gray-100 rounded-md transition-colors mt-3"
            title="Open Steps Library"
          >
            <Menu01 className="h-5 w-5 text-gray-600" />
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      className="w-80 bg-white border-r-2 border-gray-200 flex flex-col"
      style={{ height: "100vh" }}
    >
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-gray-200">
        <div className="flex items-center space-x-2">
          <div className="w-6 h-6 bg-gray-800 rounded flex items-center justify-center">
            <Plus className="h-4 w-4 text-white" />
          </div>
          <h2 className="text-lg font-semibold text-gray-900">Steps Library</h2>
        </div>
        <div className="flex items-center space-x-2">
          <button className="p-1 hover:bg-gray-100 rounded">
            <Plus className="h-4 w-4 text-gray-600" />
          </button>
          {onToggle && (
            <button
              onClick={onToggle}
              className="p-1 hover:bg-gray-100 rounded"
            >
              <ChevronLeft className="h-4 w-4 text-gray-600" />
            </button>
          )}
        </div>
      </div>

      {/* Search */}
      <div className="p-4 border-b border-gray-200">
        <div className="relative">
          <input
            type="text"
            placeholder="Search steps"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-8 pr-4 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
          <div className="absolute inset-y-0 left-0 flex items-center pl-3">
            <svg
              className="h-4 w-4 text-gray-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
          </div>
        </div>
      </div>

      {/* Categories */}
      <div className="flex-1 overflow-y-auto">
        {filteredCategories.map((category) => (
          <CategorySection
            key={category.id}
            category={category}
            isExpanded={expandedCategories.has(category.id)}
            onToggle={() => toggleCategory(category.id)}
            onAddNode={onAddNode}
          />
        ))}
      </div>
    </div>
  );
}

interface CategorySectionProps {
  category: {
    id: string;
    title: string;
    nodes: Array<{ type: string; definition: any }>;
  };
  isExpanded: boolean;
  onToggle: () => void;
  onAddNode: (nodeType: string) => void;
}

function CategorySection({
  category,
  isExpanded,
  onToggle,
  onAddNode,
}: CategorySectionProps) {
  const getCategoryColor = (categoryId: string) => {
    switch (categoryId) {
      case "triggers":
        return "text-blue-600 bg-blue-50";
      case "processing":
        return "text-purple-600 bg-purple-50";
      case "logic":
        return "text-orange-600 bg-orange-50";
      case "actions":
        return "text-green-600 bg-green-50";
      case "execution":
        return "text-red-600 bg-red-50";
      default:
        return "text-gray-600 bg-gray-50";
    }
  };

  return (
    <div className="border-b border-gray-100 last:border-b-0">
      {/* Category Header */}
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between p-3 hover:bg-gray-50 transition-colors"
      >
        <div className="flex items-center space-x-3">
          <div
            className={`w-6 h-6 rounded-full flex items-center justify-center text-xs ${getCategoryColor(category.id)}`}
          >
            {(() => {
              const iconName = getCategoryIcon(category.id);
              const IconComponent = getIconComponent(iconName);
              return <IconComponent className="h-3 w-3" />;
            })()}
          </div>
          <span className="font-medium text-gray-900 text-sm">
            {category.title}
          </span>
        </div>
        {isExpanded ? (
          <ChevronDown className="h-4 w-4 text-gray-500" />
        ) : (
          <ChevronRight className="h-4 w-4 text-gray-500" />
        )}
      </button>

      {/* Category Nodes */}
      {isExpanded && (
        <div className="bg-gray-50/50">
          {category.nodes.map(({ type, definition }) => (
            <NodeItem
              key={type}
              nodeType={type}
              definition={definition}
              categoryId={category.id}
              onAdd={() => onAddNode(type)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

interface NodeItemProps {
  nodeType: string;
  definition: any;
  onAdd: () => void;
  categoryId: string;
}

function NodeItem({ nodeType, definition, onAdd, categoryId }: NodeItemProps) {
  const getNodeColor = (categoryId: string) => {
    switch (categoryId) {
      case "triggers":
        return "text-blue-600 bg-blue-50";
      case "processing":
        return "text-purple-600 bg-purple-50";
      case "logic":
        return "text-orange-600 bg-orange-50";
      case "actions":
        return "text-green-600 bg-green-50";
      case "execution":
        return "text-red-600 bg-red-50";
      default:
        return "text-gray-600 bg-gray-50";
    }
  };

  return (
    <button
      onClick={onAdd}
      className="w-full flex items-center space-x-3 p-3 pl-12 hover:bg-white transition-colors text-left border-b border-gray-100 last:border-b-0"
    >
      <div
        className={`flex-shrink-0 w-6 h-6 rounded flex items-center justify-center text-xs ${getNodeColor(categoryId)}`}
        style={{
          backgroundColor:
            categoryId === "processing"
              ? "rgb(250 245 255)"
              : categoryId === "logic"
                ? "rgb(255 247 237)"
                : categoryId === "actions"
                  ? "rgb(240 253 244)"
                  : categoryId === "triggers"
                    ? "rgb(239 246 255)"
                    : categoryId === "execution"
                      ? "rgb(254 242 242)"
                      : "rgb(249 250 251)",
          color:  
            categoryId === "processing"
              ? "rgb(147 51 234)"
              : categoryId === "logic"
                ? "rgb(234 88 12)"
                : categoryId === "actions"
                  ? "rgb(22 163 74)"
                  : categoryId === "triggers"
                    ? "rgb(37 99 235)"
                    : categoryId === "execution"
                      ? "rgb(220 38 38)"
                      : "rgb(75 85 99)",
        }}
      >
        {(() => {
          const IconComponent = getIconComponent(definition.icon);
          return <IconComponent className="h-4 w-4" />;
        })()}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-gray-900 truncate">
          {definition.title}
        </p>
        <p className="text-xs text-gray-500 truncate">{nodeType}</p>
      </div>
    </button>
  );
}
