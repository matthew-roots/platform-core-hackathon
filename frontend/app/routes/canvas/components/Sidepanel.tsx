import { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Plus,
  Menu01,
  Zap,
  Database01,
  GitBranch01,
  File01,
  Mail01,
  Clock,
  Upload01,
  RefreshCcw01,
  HelpCircle,
  Repeat01,
  PauseSquare,
  Shield01,
  Copy01,
  Settings01,
  Heart,
  CreditCard01,
} from "@untitledui/icons";
import { nodeCategories } from "../utils/mockData";
import type { NodeTemplate, NodeCategory } from "../types";

// Icon mapping function to get the actual icon component
const getIconComponent = (iconName: string) => {
  const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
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
  };

  return iconMap[iconName] || File01; // Default fallback icon
};

interface SidepanelProps {
  isOpen: boolean;
  onToggle: () => void;
  onNodeAdd: (template: NodeTemplate) => void;
}

export function Sidepanel({ isOpen, onToggle, onNodeAdd }: SidepanelProps) {
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(
    new Set(["triggers"]), // Start with triggers expanded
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

  const filteredCategories = nodeCategories
    .map((category) => ({
      ...category,
      nodes: category.nodes.filter(
        (node) =>
          node.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          node.description.toLowerCase().includes(searchQuery.toLowerCase()),
      ),
    }))
    .filter((category) => category.nodes.length > 0);

  return (
    <>
      {/* Overlay for mobile */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 z-40 lg:hidden"
          onClick={onToggle}
        />
      )}

      {/* Collapsed Sidebar */}
      {!isOpen && (
        <div
          className="fixed top-16 left-0 bg-white border-r-2 border-gray-200 z-40 flex flex-col items-center w-16"
          style={{ height: "calc(100vh - 4rem)" }}
        >
          <button
            onClick={onToggle}
            className="p-2 hover:bg-gray-100 rounded-md transition-colors mt-3"
            title="Open Node Library"
          >
            <Menu01 className="h-5 w-5 text-gray-600" />
          </button>
        </div>
      )}

      {/* Main Sidepanel */}
      <div
        className={`
          fixed top-16 left-0 bg-white z-40 
          transition-transform duration-300 ease-in-out
          ${isOpen ? "translate-x-0" : "-translate-x-full"}
          w-80 border-r-2 border-gray-200 flex flex-col
        `}
        style={{ height: "calc(100vh - 4rem)" }}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-200">
          <div className="flex items-center space-x-2">
            <div className="w-6 h-6 bg-gray-800 rounded flex items-center justify-center">
              <Plus className="h-4 w-4 text-white" />
            </div>
            <h2 className="text-lg font-semibold text-gray-900">Nodes</h2>
          </div>
          <div className="flex items-center space-x-2">
            <button className="p-1 hover:bg-gray-100 rounded">
              <Plus className="h-4 w-4 text-gray-600" />
            </button>
            <button
              onClick={onToggle}
              className="p-1 hover:bg-gray-100 rounded"
            >
              <ChevronLeft className="h-4 w-4 text-gray-600" />
            </button>
          </div>
        </div>

        {/* Search */}
        <div className="p-4 border-b border-gray-200">
          <div className="relative">
            <input
              type="text"
              placeholder="Search nodes"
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
              onNodeAdd={onNodeAdd}
            />
          ))}
        </div>
      </div>
    </>
  );
}

interface CategorySectionProps {
  category: NodeCategory;
  isExpanded: boolean;
  onToggle: () => void;
  onNodeAdd: (template: NodeTemplate) => void;
}

function CategorySection({
  category,
  isExpanded,
  onToggle,
  onNodeAdd,
}: CategorySectionProps) {
  const getCategoryColor = (categoryId: string) => {
    switch (categoryId) {
      case "triggers":
        return "text-orange-600 bg-orange-50";
      case "data":
        return "text-green-600 bg-green-50";
      case "logic":
        return "text-purple-600 bg-purple-50";
      case "idp":
        return "text-blue-600 bg-blue-50";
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
              const IconComponent = getIconComponent(category.icon);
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
          {category.nodes.map((node) => (
            <NodeItem key={node.id} node={node} onAdd={() => onNodeAdd(node)} />
          ))}
        </div>
      )}
    </div>
  );
}

interface NodeItemProps {
  node: NodeTemplate;
  onAdd: () => void;
}

function NodeItem({ node, onAdd }: NodeItemProps) {
  return (
    <button
      onClick={onAdd}
      className="w-full flex items-center space-x-3 p-3 pl-12 hover:bg-white transition-colors text-left border-b border-gray-100 last:border-b-0"
    >
      <div className="flex-shrink-0 w-6 h-6 bg-gray-100 rounded flex items-center justify-center text-xs">
        {(() => {
          const IconComponent = getIconComponent(node.icon);
          return <IconComponent className="h-4 w-4 text-gray-600" />;
        })()}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-gray-900 truncate">
          {node.title}
        </p>
        <p className="text-xs text-gray-500 truncate">{node.description}</p>
      </div>
    </button>
  );
}
