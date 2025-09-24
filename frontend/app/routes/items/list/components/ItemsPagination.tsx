import { Button } from "@/components/base/buttons/button";
import { Tooltip, TooltipTrigger } from "@/components/base/tooltip/tooltip";

export const ItemsPagination = () => {
  return (
    <div className="flex justify-end items-center px-10 py-4 border-t border-[#e9eaeb]">
      <div className="flex items-center gap-6">
        <div className="text-sm text-[#181d1f] flex items-center gap-1">
          <span className="font-bold">1</span>
          <span className="font-normal">to</span>
          <span className="font-bold">8</span>
          <span className="font-normal">of</span>
          <span className="font-bold">25</span>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Tooltip title="First page" placement="top">
              <TooltipTrigger>
                <Button
                  color="tertiary"
                  size="sm"
                  iconLeading={() => (
                    <svg
                      className="w-4 h-4"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M11 19l-7-7 7-7M19 19l-7-7 7-7"
                      />
                    </svg>
                  )}
                />
              </TooltipTrigger>
            </Tooltip>
            <Tooltip title="Previous page" placement="top">
              <TooltipTrigger>
                <Button
                  color="tertiary"
                  size="sm"
                  iconLeading={() => (
                    <svg
                      className="w-4 h-4"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M15 19l-7-7 7-7"
                      />
                    </svg>
                  )}
                />
              </TooltipTrigger>
            </Tooltip>
          </div>
          <div className="text-sm text-[#181d1f] flex items-center gap-1">
            <span className="font-normal">Page</span>
            <span className="font-bold">1</span>
            <span className="font-normal">of</span>
            <span className="font-bold">4</span>
          </div>
          <div className="flex items-center gap-2">
            <Tooltip title="Next page" placement="top">
              <TooltipTrigger>
                <Button
                  color="tertiary"
                  size="sm"
                  iconLeading={() => (
                    <svg
                      className="w-4 h-4"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M9 5l7 7-7 7"
                      />
                    </svg>
                  )}
                />
              </TooltipTrigger>
            </Tooltip>
            <Tooltip title="Last page" placement="top">
              <TooltipTrigger>
                <Button
                  color="tertiary"
                  size="sm"
                  iconLeading={() => (
                    <svg
                      className="w-4 h-4"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M5 5l7 7-7 7M13 5l7 7-7 7"
                      />
                    </svg>
                  )}
                />
              </TooltipTrigger>
            </Tooltip>
          </div>
        </div>
      </div>
    </div>
  );
};
