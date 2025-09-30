import React, { useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  Mail01,
  Clock,
  Globe01,
  Upload01,
  Database01,
  GitBranch01,
  Zap,
  Settings01,
  File01,
  Code01,
  User01,
  Link01,
  ChevronRight,
} from "@untitledui/icons";
import { getNodesByCategory } from "../../lib/nodeRegistry";

// Get category icon and color based on category name
const getCategoryConfig = (categoryKey: string) => {
  switch (categoryKey) {
    case "triggers":
    case "trigger":
      return {
        icon: Zap,
        color: "bg-orange-500",
        label: "Triggers",
      };
    case "processing":
    case "data":
      return {
        icon: Database01,
        color: "bg-green-500",
        label: "Data",
      };
    case "logic":
      return {
        icon: GitBranch01,
        color: "bg-purple-500",
        label: "Logic",
      };
    case "actions":
      return {
        icon: Link01,
        color: "bg-red-500",
        label: "Integration",
      };
    case "execution":
      return {
        icon: Settings01,
        color: "bg-gray-500",
        label: "Execution",
      };
    case "integration":
      return {
        icon: Link01,
        color: "bg-red-500",
        label: "Integration",
      };
    case "idp":
      return {
        icon: File01,
        color: "bg-blue-500",
        label: "IDP",
      };
    default:
      return {
        icon: Settings01,
        color: "bg-gray-500",
        label: categoryKey.charAt(0).toUpperCase() + categoryKey.slice(1),
      };
  }
};

// Icon mapping function to get the actual icon component
function getNodeIcon(
  iconName?: string,
): React.ComponentType<{ className?: string }> {
  if (!iconName) {
    return File01;
  }

  // Direct emoji mappings
  const emojiMap: Record<
    string,
    React.ComponentType<{ className?: string }>
  > = {
    "👤": User01,
    "🚀": Zap,
    "📁": Upload01,
    "🤖": Settings01,
  };

  // Check emoji mapping first
  if (emojiMap[iconName]) {
    return emojiMap[iconName];
  }

  // Direct component name mappings (including all available icons)
  const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
    GitBranch01: GitBranch01,
    Settings01: Settings01,
    Mail01: Mail01,
    Clock: Clock,
    Globe01: Globe01,
    Upload01: Upload01,
    Database01: Database01,
    Zap: Zap,
    File01: File01,
    Code01: Code01,
    User01: User01,
    Link01: Link01,
  };

  // Check direct component name mapping
  if (iconMap[iconName]) {
    return iconMap[iconName];
  }

  // Fallback pattern mappings for common node types
  const fallbackMap: Record<
    string,
    React.ComponentType<{ className?: string }>
  > = {
    trigger: Zap,
    http: Globe01,
    email: Mail01,
    database: Database01,
    upload: Upload01,
    code: Code01,
    user: User01,
    switch: User01,
    schedule: Clock,
    git: GitBranch01,
    ai: Settings01,
    file: File01,
    link: Link01,
  };

  // Try lowercase mapping
  const lowerIconName = iconName.toLowerCase();
  if (fallbackMap[lowerIconName]) {
    return fallbackMap[lowerIconName];
  }

  // Find partial matches
  for (const [key, icon] of Object.entries(fallbackMap)) {
    if (lowerIconName.includes(key) || key.includes(lowerIconName)) {
      return icon;
    }
  }

  return File01;
}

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
  const nodesByCategory = getNodesByCategory();

  // Initialize with all available categories expanded by default
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(
    new Set(Object.keys(nodesByCategory)),
  );
  const [searchQuery, setSearchQuery] = useState("");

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
      config: getCategoryConfig(category),
      nodes: nodes.filter(
        ({ type, definition }) =>
          definition.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          type.toLowerCase().includes(searchQuery.toLowerCase()),
      ),
    }))
    .filter((category) => category.nodes.length > 0);

  if (!isOpen) {
    return (
      <div className="w-12 bg-white border-r border-gray-200 flex flex-col items-center py-4">
        {onToggle && (
          <button
            onClick={onToggle}
            className="p-2 hover:bg-gray-100 rounded-md transition-colors"
            title="Open Steps Library"
          >
            <ChevronRight className="h-5 w-5 text-gray-600" />
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="w-[456px] bg-white border-r border-gray-200 flex flex-col h-full">
      {/* Header */}
      <div className="flex-shrink-0 flex items-center justify-between p-4 border-b border-gray-200">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-gray-700">Nodes</span>
        </div>
        {onToggle && (
          <button
            onClick={onToggle}
            className="p-1 hover:bg-gray-100 rounded transition-colors"
          >
            <ChevronLeft className="h-4 w-4 text-gray-500" />
          </button>
        )}
      </div>

      {/* Search */}
      <div className="flex-shrink-0 p-4 border-b border-gray-200">
        <div className="relative">
          <div className="absolute left-3 top-1/2 transform -translate-y-1/2">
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
          <input
            type="text"
            placeholder="Search nodes"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-3 py-2 text-sm bg-gray-100 border-0 rounded-2xl focus:outline-none focus:ring-2 focus:ring-blue-500 placeholder-gray-500"
          />
        </div>
      </div>

      {/* Categories - Scrollable Content */}
      <div className="flex-1 overflow-y-scroll min-h-0 h-0">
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
    config: {
      icon: React.ComponentType<{ className?: string }>;
      color: string;
      label: string;
    };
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
  const IconComponent = category.config.icon;

  return (
    <div className="border-b border-gray-100">
      {/* Category Header */}
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between px-4 py-3 hover:bg-gray-50 transition-colors"
      >
        <div className="flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full ${category.config.color}`} />
          <span className="text-sm font-medium text-gray-900">
            {category.config.label}
          </span>
        </div>
        {isExpanded ? (
          <ChevronDown className="h-4 w-4 text-gray-400" />
        ) : (
          <ChevronRight className="h-4 w-4 text-gray-400" />
        )}
      </button>

      {/* Category Nodes */}
      {isExpanded && (
        <div className="px-4 pb-4">
          <div className="grid grid-cols-2 gap-3">
            {category.nodes.map(({ type, definition }) => (
              <NodeItem
                key={type}
                nodeType={type}
                definition={definition}
                categoryColor={category.config.color}
                onAdd={() => onAddNode(type)}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

interface NodeItemProps {
  nodeType: string;
  definition: any;
  categoryColor: string;
  onAdd: () => void;
}

function NodeItem({
  nodeType,
  definition,
  categoryColor,
  onAdd,
}: NodeItemProps) {
  // Helper function to check if icon exists in mapping
  const hasIcon = (iconName: string) => {
    const iconMap: Record<
      string,
      React.ComponentType<{ className?: string }>
    > = {
      GitBranch01: GitBranch01,
      Settings01: Settings01,
      Mail01: Mail01,
      Clock: Clock,
      Globe01: Globe01,
      Upload01: Upload01,
      Database01: Database01,
      Zap: Zap,
      File01: File01,
      Code01: Code01,
      User01: User01,
      Link01: Link01,
      "👤": User01,
      "🚀": Zap,
      "📁": Upload01,
      "🤖": Settings01,
    };
    return iconName in iconMap;
  };

  // Try multiple strategies to get an icon
  let iconName = definition.icon;

  // If no direct icon match, try node type and title based mapping
  if (!iconName || !hasIcon(iconName)) {
    const fallbackName =
      nodeType.toLowerCase().replace(/\s+/g, "-") ||
      definition.title?.toLowerCase().replace(/\s+/g, "-") ||
      "file";
    iconName = fallbackName;
  }

  const IconComponent = getNodeIcon(iconName);

  return (
    <button
      onClick={onAdd}
      className="w-full bg-white hover:bg-gray-50 transition-colors text-left p-3 rounded-lg"
    >
      <div className="flex items-start gap-3">
        <div
          className={`flex-shrink-0 w-8 h-8 ${categoryColor} rounded-lg flex items-center justify-center`}
        >
          <IconComponent className="h-4 w-4 text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-gray-900 truncate">
            {definition.title}
          </p>
          <p className="text-xs text-gray-500 truncate mt-0.5">
            {definition.description || nodeType}
          </p>
        </div>
      </div>
    </button>
  );
}
