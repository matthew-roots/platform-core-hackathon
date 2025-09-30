import {
  Plus,
  StickerSquare,
  GraduationHat02,
  Variable,
} from "@untitledui/icons";

// Dataflow icon - using a custom SVG since it's specific
const DataflowIcon = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 20 20"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
  >
    <path
      d="M3.33333 8.33333C4.25381 8.33333 5 7.58714 5 6.66667C5 5.74619 4.25381 5 3.33333 5C2.41286 5 1.66667 5.74619 1.66667 6.66667C1.66667 7.58714 2.41286 8.33333 3.33333 8.33333Z"
      stroke="currentColor"
      strokeWidth="1.67"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M16.6667 8.33333C17.5871 8.33333 18.3333 7.58714 18.3333 6.66667C18.3333 5.74619 17.5871 5 16.6667 5C15.746 5 15 5.74619 15 6.66667C15 7.58714 15.746 8.33333 16.6667 8.33333Z"
      stroke="currentColor"
      strokeWidth="1.67"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M10 15C11.3807 15 12.5 13.8807 12.5 12.5C12.5 11.1193 11.3807 10 10 10C8.61929 10 7.5 11.1193 7.5 12.5C7.5 13.8807 8.61929 15 10 15Z"
      stroke="currentColor"
      strokeWidth="1.67"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M5 6.66667L7.5 12.5"
      stroke="currentColor"
      strokeWidth="1.67"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M15 6.66667L12.5 12.5"
      stroke="currentColor"
      strokeWidth="1.67"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

interface NavigationProps {
  onToggleStepsLibrary: () => void;
  onToggleVariablesPanel: () => void;
  isStepsLibraryOpen?: boolean;
  isVariablesPanelOpen?: boolean;
}

export function Navigation({
  onToggleStepsLibrary,
  onToggleVariablesPanel,
  isStepsLibraryOpen = false,
  isVariablesPanelOpen = false,
}: NavigationProps) {
  const navItems = [
    {
      id: "flows",
      icon: DataflowIcon,
      label: "Flows",
      onClick: () => {
        // TODO: Implement flows list
        console.log("Flows clicked - not implemented yet");
      },
      active: false,
      disabled: true,
    },
    {
      id: "add-node",
      icon: Plus,
      label: "Add Node",
      onClick: onToggleStepsLibrary,
      active: isStepsLibraryOpen,
      disabled: false,
    },
    {
      id: "notes",
      icon: StickerSquare,
      label: "Notes",
      onClick: () => {
        // TODO: Implement notes feature
        console.log("Notes clicked - not implemented yet");
      },
      active: false,
      disabled: true,
    },
    {
      id: "knowledge",
      icon: GraduationHat02,
      label: "Knowledge Hub",
      onClick: () => {
        // TODO: Implement knowledge hub
        console.log("Knowledge Hub clicked - not implemented yet");
      },
      active: false,
      disabled: true,
    },
    {
      id: "variables",
      icon: Variable,
      label: "Variables",
      onClick: onToggleVariablesPanel,
      active: isVariablesPanelOpen,
      disabled: false,
    },
  ];

  return (
    <div
      className="box-border content-stretch flex flex-col gap-[16px] isolate items-start px-0 py-[8px] relative size-full bg-white border-r border-gray-200"
      style={{ width: "72px", height: "100vh" }}
    >
      <div className="box-border content-stretch flex flex-col gap-[2px] items-center px-[16px] py-0 relative shrink-0 w-full z-[1]">
        {navItems.map((item) => {
          const IconComponent = item.icon;
          return (
            <button
              key={item.id}
              onClick={item.onClick}
              disabled={item.disabled}
              className={`
                box-border content-stretch flex items-center justify-center overflow-clip p-[8px] relative rounded-[6px] shrink-0 size-[40px] transition-colors
                ${
                  item.active
                    ? "bg-gray-100 text-purple-700"
                    : item.disabled
                      ? "text-gray-400 cursor-not-allowed"
                      : "text-purple-700 hover:bg-gray-50"
                }
              `}
              title={item.label}
            >
              <div className="overflow-clip relative shrink-0 size-[20px]">
                <IconComponent className="w-5 h-5" />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
