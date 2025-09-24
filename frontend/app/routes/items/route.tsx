import { TableCard } from "../../components/application/table/table";
import { Tabs } from "@/components/application/tabs/tabs";
import { InputBase } from "@/components/base/input/input";
import { Button } from "@/components/base/buttons/button";
import { Tooltip, TooltipTrigger } from "@/components/base/tooltip/tooltip";
import { ItemsStatsCards } from "./list/components/ItemsStatsCards";
import { ItemsTable } from "./list/components/ItemsTable";
import { ItemsPageHeader } from "./list/components/ItemsPageHeader";
import { ItemsPagination } from "./list/components/ItemsPagination";
import { useItemsFiltering } from "./list/hooks";
import { useItemsData } from "./list/hooks";
import { type FilterTab } from "./list/types";

export default function ItemsIndexPage() {
  const { activeFilter, setActiveFilter } = useItemsFiltering();
  const { items, stats, isLoading, error } = useItemsData();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-lg text-gray-600">Loading work items...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-lg text-red-600">
          Error loading work items: {error.message}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#fdfdfd] min-h-screen">
      {/* Page Header */}
      <div className="bg-white border-b border-[#e9eaeb] px-6 py-6">
        <ItemsPageHeader />
      </div>

      {/* Main Content */}
      <div className="px-20 py-6">
        {/* Statistics Cards */}
        <ItemsStatsCards stats={stats} />

        {/* Table Section */}
        <TableCard.Root size="md">
          <TableCard.Header
            title="Work Items"
            contentTrailing={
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
                      className="w-5 h-5 ml-4"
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
                  className="max-w-[296px] w-full [&_input]:pl-14"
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
            }
          />
          <ItemsTable items={items} />
          <ItemsPagination />
        </TableCard.Root>
      </div>
    </div>
  );
}
