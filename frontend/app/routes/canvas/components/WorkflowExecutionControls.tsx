import { Play } from "@untitledui/icons";

const playIcon = "http://localhost:3845/assets/ee9bf5cb13370b68550e1057cc2f0efa28415106.svg";

interface WorkflowExecutionControlsProps {
  onViewRuns?: () => void;
  onRunWorkflow?: () => void;
}

export function WorkflowExecutionControls({
  onViewRuns,
  onRunWorkflow,
}: WorkflowExecutionControlsProps) {
  return (
    <div 
      className="flex gap-2 items-center justify-center"
      data-name="Navigation" 
      data-node-id="1107:8575"
    >
      {/* View Runs Button */}
      <div className="grid-cols-[max-content] grid-rows-[max-content] inline-grid place-items-start relative shrink-0">
        <div className="[grid-area:1_/_1] grid-cols-[max-content] grid-rows-[max-content] inline-grid leading-[0] ml-0 mt-0 place-items-start relative">
          <button
            onClick={onViewRuns}
            className="[grid-area:1_/_1] bg-white ml-0 mt-0 relative rounded-lg hover:bg-gray-50 transition-colors"
            data-name="Buttons/Button"
            data-node-id="1107:8578"
          >
            <div className="box-border content-stretch flex gap-1 items-center justify-center overflow-clip px-3 py-2 relative">
              <div className="box-border content-stretch flex items-center justify-center px-0.5 py-0 relative shrink-0">
                <div className="font-semibold leading-[0] not-italic relative shrink-0 text-[#321660] text-sm text-nowrap">
                  <p className="leading-5 whitespace-pre">View Runs</p>
                </div>
              </div>
            </div>
            <div className="absolute inset-0 pointer-events-none shadow-[0px_0px_0px_1px_inset_rgba(10,13,18,0.18),0px_-2px_0px_0px_inset_rgba(10,13,18,0.05)]" />
            <div aria-hidden="true" className="absolute border border-[#d5d7da] border-solid inset-0 pointer-events-none rounded-lg shadow-[0px_1px_2px_0px_rgba(10,13,18,0.05)]" />
          </button>
        </div>
      </div>

      {/* Play Button */}
      <div className="grid-cols-[max-content] grid-rows-[max-content] inline-grid place-items-start relative shrink-0">
        <div className="[grid-area:1_/_1] grid-cols-[max-content] grid-rows-[max-content] inline-grid leading-[0] ml-0 mt-0 place-items-start relative">
          <button
            onClick={onRunWorkflow}
            className="[grid-area:1_/_1] bg-[#8b37ff] hover:bg-[#7c2ef0] ml-0 mt-0 relative rounded-lg transition-colors"
            data-name="Buttons/Button"
            data-node-id="1107:8581"
            title="Run Workflow"
          >
            <div className="box-border content-stretch flex items-center justify-center overflow-clip p-2 relative">
              <div className="overflow-clip relative shrink-0 size-5">
                <div className="absolute inset-[11.96%_20.01%_11.96%_20.83%]">
                  <div className="absolute inset-[-5.48%_-7.04%]">
                    <Play className="block max-w-none size-full text-white" />
                  </div>
                </div>
              </div>
            </div>
            <div className="absolute inset-0 pointer-events-none shadow-[0px_0px_0px_1px_inset_rgba(10,13,18,0.18),0px_-2px_0px_0px_inset_rgba(10,13,18,0.05)]" />
            <div aria-hidden="true" className="absolute border-2 border-[rgba(255,255,255,0.12)] border-solid inset-0 pointer-events-none rounded-lg shadow-[0px_1px_2px_0px_rgba(10,13,18,0.05)]" />
          </button>
        </div>
      </div>
    </div>
  );
}
