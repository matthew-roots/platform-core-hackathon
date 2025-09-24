import { Button } from "@/components/base/buttons/button";
import { Tabs } from "@/components/application/tabs/tabs";
import { InputBase } from "@/components/base/input/input";
import { Tooltip, TooltipTrigger } from "@/components/base/tooltip/tooltip";
import type { FilterTab } from "../types";

interface ItemsTableControlsProps {
  activeFilter: FilterTab;
  setActiveFilter: (filter: FilterTab) => void;
}

export const ItemsTableControls = ({
  activeFilter,
  setActiveFilter,
}: ItemsTableControlsProps) => {
  return (
    <div className="flex items-center gap-3">
      {/* Filter Tabs */}
      <Tabs
        selectedKey={activeFilter}
        onSelectionChange={(key) => setActiveFilter(key as FilterTab)}
      >
        <Tabs.List
          type="button-border"
          size="sm"
          items={[
            { id: "all", label: "View all" },
            { id: "needs-attention", label: "Needs attention" },
            { id: "assigned-to-me", label: "Assigned to me" },
          ]}
        />
      </Tabs>

      {/* Search and Actions */}
      <InputBase
        placeholder="Search"
        size="sm"
        icon={() => (
          <svg
            className="w-5 h-5"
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
        )}
        shortcut="⌘K"
        className="max-w-[296px] w-full"
      />
      <Tooltip title="Filter items" placement="top">
        <TooltipTrigger>
          <Button
            color="secondary"
            size="sm"
            iconLeading={() => (
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.414A1 1 0 013 6.707V4z"
                />
              </svg>
            )}
          >
            Filters
          </Button>
        </TooltipTrigger>
      </Tooltip>
      <Tooltip title="Customize table columns" placement="top">
        <TooltipTrigger>
          <Button color="secondary" size="sm">
            Configure Columns
          </Button>
        </TooltipTrigger>
      </Tooltip>
    </div>
  );
};
