import { Badge } from "@/components/base/badges/badges";
import { ProgressBarBase } from "@/components/base/progress-indicators/progress-indicators";
import {
  Table,
  TableRowActionsDropdown,
} from "@/components/application/table/table";
import { StatusDot } from "./StatusDot";
import { getStatusConfig, getProgressPercentage } from "../utils";
import type { ExtendedWorkItem } from "../types";
import { useNavigate } from "react-router";

interface ItemsTableProps {
  items: ExtendedWorkItem[];
}

export const ItemsTable = ({ items }: ItemsTableProps) => {
  const navigate = useNavigate();

  const handleRowClick = (item: ExtendedWorkItem) => {
    navigate(`/items/123`);
  };

  return (
    <Table selectionMode="multiple" size="md" className="w-full">
      <Table.Header>
        <Table.Head label="Agent Summary" />
        <Table.Head label="Status" allowsSorting />
        <Table.Head label="Item ID" allowsSorting />
        <Table.Head
          label="Agent Processing Time"
          allowsSorting
          tooltip="Time taken by AI agent to process this item"
        />
        <Table.Head label="Reviewer" allowsSorting />
        <Table.Head />
      </Table.Header>
      <Table.Body items={items}>
        {(item: ExtendedWorkItem) => {
          const statusConfig = getStatusConfig(item.status);
          const progressPercentage = getProgressPercentage(
            item.agentProcessingTime,
          );

          return (
            <Table.Row
              key={item.id}
              onAction={() => handleRowClick(item)}
              className="cursor-pointer hover:bg-gray-50 transition-colors"
            >
              <Table.Cell>
                <div className="max-w-md">
                  <div className="font-medium text-[#321660] text-sm leading-5">
                    {item.summary}
                  </div>
                  <div className="text-sm text-[#535862] leading-5 truncate">
                    {item.description}
                  </div>
                </div>
              </Table.Cell>
              <Table.Cell>
                <div className="flex justify-center">
                  <Badge
                    type="color"
                    size="sm"
                    color={
                      item.status === "completed"
                        ? "success"
                        : item.status === "in_progress"
                          ? "blue"
                          : "error"
                    }
                    className="gap-1"
                  >
                    <StatusDot status={item.status} />
                    {statusConfig.label}
                  </Badge>
                </div>
              </Table.Cell>
              <Table.Cell>
                <span className="text-sm text-[#321660]">{item.id}</span>
              </Table.Cell>
              <Table.Cell>
                <div className="w-[164px]">
                  {item.isComplete ? (
                    <div className="flex flex-col gap-2 items-end">
                      <ProgressBarBase
                        value={100}
                        className="bg-[#e9eaeb]"
                        progressClassName="bg-[#079455]"
                      />
                      <div className="text-xs font-medium text-[#414651] text-center">
                        completed in {item.agentProcessingTime} min
                      </div>
                    </div>
                  ) : (
                    <ProgressBarBase
                      value={progressPercentage}
                      className="bg-[#e9eaeb]"
                      progressClassName="bg-[#8b37ff]"
                    />
                  )}
                </div>
              </Table.Cell>
              <Table.Cell>
                <span className="text-sm text-[#321660]">
                  {item.assignedToUser.email}
                </span>
              </Table.Cell>
              <Table.Cell>
                <div className="flex justify-end">
                  <TableRowActionsDropdown />
                </div>
              </Table.Cell>
            </Table.Row>
          );
        }}
      </Table.Body>
    </Table>
  );
};
