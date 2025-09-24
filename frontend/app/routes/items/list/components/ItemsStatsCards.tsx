import { Button } from "@/components/base/buttons/button";
import { Tooltip, TooltipTrigger } from "@/components/base/tooltip/tooltip";
import { ChangeIndicator } from "./ChangeIndicator";
import type { ItemsStats } from "../types";

interface ItemsStatsCardsProps {
  stats: ItemsStats;
}

export const ItemsStatsCards = ({ stats }: ItemsStatsCardsProps) => {
  return (
    <div className="flex flex-wrap gap-5 mb-8">
      {/* Requires Review */}
      <div className="flex-1 min-w-[240px] bg-white rounded-xl border border-[#e9eaeb] p-5 shadow-sm relative">
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium text-[#535862]">Requires Review</p>
          <div className="flex items-end gap-4">
            <p className="text-3xl font-semibold text-[#f04438] leading-[38px]">
              {stats.requiresReview}
            </p>
          </div>
        </div>
        <Tooltip title="View details" placement="top">
          <TooltipTrigger>
            <Button
              color="secondary"
              size="sm"
              className="absolute top-5 right-5"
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
                    d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zM12 13a1 1 0 110-2 1 1 0 010 2zM12 20a1 1 0 110-2 1 1 0 010 2z"
                  />
                </svg>
              )}
            />
          </TooltipTrigger>
        </Tooltip>
      </div>

      {/* In Progress */}
      <div className="flex-1 min-w-[240px] bg-white rounded-xl border border-[#e9eaeb] p-5 shadow-sm relative">
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium text-[#535862]">In Progress</p>
          <div className="flex items-end gap-4">
            <p className="text-3xl font-semibold text-[#181d27] leading-[38px]">
              {stats.inProgress}
            </p>
            {stats.inProgressChange && (
              <ChangeIndicator
                type="increase"
                value={`${stats.inProgressChange}%`}
              />
            )}
          </div>
        </div>
        <Tooltip title="View in progress items" placement="top">
          <TooltipTrigger>
            <Button
              color="secondary"
              size="sm"
              className="absolute top-5 right-5"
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
                    d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zM12 13a1 1 0 110-2 1 1 0 010 2zM12 20a1 1 0 110-2 1 1 0 010 2z"
                  />
                </svg>
              )}
            />
          </TooltipTrigger>
        </Tooltip>
      </div>

      {/* Complete */}
      <div className="flex-1 min-w-[240px] bg-white rounded-xl border border-[#e9eaeb] p-5 shadow-sm relative">
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium text-[#535862]">Complete</p>
          <div className="flex items-end gap-4">
            <p className="text-3xl font-semibold text-[#17b26a] leading-[38px]">
              {stats.complete}
            </p>
            {stats.completeChange && (
              <ChangeIndicator
                type="decrease"
                value={`${Math.abs(stats.completeChange)}%`}
              />
            )}
          </div>
        </div>
        <Tooltip title="View completed items" placement="top">
          <TooltipTrigger>
            <Button
              color="secondary"
              size="sm"
              className="absolute top-5 right-5"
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
                    d="M12 5v.01M12 12v.01M12 19v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zM12 13a1 1 0 110-2 1 1 0 010 2zM12 20a1 1 0 110-2 1 1 0 010 2z"
                  />
                </svg>
              )}
            />
          </TooltipTrigger>
        </Tooltip>
      </div>

      {/* Time Saved */}
      <div className="flex-1 min-w-[240px] bg-white rounded-xl border border-[#e9eaeb] p-5 shadow-sm relative">
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium text-[#535862]">
            Time Saved by Agent (min)
          </p>
          <div className="flex items-end gap-4">
            <p className="text-3xl font-semibold text-[#0086c9] leading-[38px]">
              {stats.timeSavedByAgent}
            </p>
            {stats.timeSavedChange && (
              <ChangeIndicator
                type="decrease"
                value={`${Math.abs(stats.timeSavedChange)}%`}
              />
            )}
          </div>
        </div>
        <Tooltip title="View time savings report" placement="top">
          <TooltipTrigger>
            <Button
              color="secondary"
              size="sm"
              className="absolute top-5 right-5"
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
                    d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zM12 13a1 1 0 110-2 1 1 0 010 2zM12 20a1 1 0 110-2 1 1 0 010 2z"
                  />
                </svg>
              )}
            />
          </TooltipTrigger>
        </Tooltip>
      </div>
    </div>
  );
};
