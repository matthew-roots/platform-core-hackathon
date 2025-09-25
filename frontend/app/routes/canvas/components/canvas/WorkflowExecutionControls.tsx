import { Play } from "@untitledui/icons";
import { Button } from "@/components/base/buttons/button";

interface WorkflowExecutionControlsProps {
  onViewRuns?: () => void;
  onRunWorkflow?: () => void;
  onSaveFlow?: () => void;
  isRunning?: boolean;
  isSaving?: boolean;
}

export function WorkflowExecutionControls({
  onViewRuns,
  onRunWorkflow,
  onSaveFlow,
  isRunning = false,
  isSaving = false,
}: WorkflowExecutionControlsProps) {
  return (
    <div className="flex gap-2 items-center justify-center">
      {/* Save Button */}
      {onSaveFlow && (
        <Button
          size="sm"
          color="secondary"
          onClick={onSaveFlow}
          isDisabled={isSaving}
          isLoading={isSaving}
          showTextWhileLoading
        >
          Publish
        </Button>
      )}

      {/* View Runs Button */}
      <Button size="sm" color="secondary" onClick={onViewRuns}>
        View Runs
      </Button>

      {/* Run Button */}
      <Button
        size="sm"
        color="primary"
        onClick={onRunWorkflow}
        isDisabled={isRunning}
        isLoading={isRunning}
        iconLeading={!isRunning ? Play : undefined}
        showTextWhileLoading
        className="px-3"
      >
        {isRunning ? "Running..." : "Run"}
      </Button>
    </div>
  );
}
