import { Button } from "@/components/base/buttons/button";
import { Dropdown } from "@/components/base/dropdown/dropdown";

export const ItemsPageHeader = () => {
  return (
    <div className="flex items-center gap-4">
      <h1 className="text-2xl font-semibold text-[#181d27]">Work Items</h1>
      <Dropdown.Root>
        <Button
          color="secondary"
          size="sm"
          className="min-w-[140px] justify-between"
          iconTrailing={() => (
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
                d="M19 9l-7 7-7-7"
              />
            </svg>
          )}
        >
          FNOL
        </Button>
        <Dropdown.Popover>
          <Dropdown.Menu>
            <Dropdown.Item>FNOL</Dropdown.Item>
            <Dropdown.Item>Claims</Dropdown.Item>
            <Dropdown.Item>Underwriting</Dropdown.Item>
          </Dropdown.Menu>
        </Dropdown.Popover>
      </Dropdown.Root>
    </div>
  );
};
