# Step Configuration Modal Components

The Step Configuration Modal system has been redesigned to support a flexible three-panel layout with step-type-specific rendering that adapts based on the node/step type being configured.

## Architecture

### Main Modal Component

- **StepConfigurationModal.tsx**: The main modal container that orchestrates the three-panel layout

### Panel Components

- **InputsPanel.tsx**: Left panel showing available workflow inputs and variables
- **StepSettingsPanel.tsx**: Center panel containing the step's configuration fields (always shown) - acts as a router to render the appropriate step-specific component
- **OutputsPanel.tsx**: Right panel showing step outputs and schema

### Step-Specific Settings Components

The system now supports specialized UI components for different step types:

- **HttpStepSettings.tsx**: Custom tabbed interface for HTTP requests (Parameters, Headers, Body)
- **ScheduleStepSettings.tsx**: Schedule-specific UI with retry settings and error handling
- **IgptStepSettings.tsx**: AI-powered extraction with model configuration and output format selection
- **DefaultStepSettings.tsx**: Generic fallback component for simple step configurations

### Supporting Components

- **DynamicField.tsx**: Reusable form field component for different input types
- **types.ts**: TypeScript type definitions
- **mockSteps.ts**: Mock data for testing different step configurations

## Panel Visibility Logic

Each step/node type can specify which panels to show using flags in the Step interface:

```typescript
interface Step {
  showInputsPanel?: boolean; // Show left inputs panel
  showOutputsPanel?: boolean; // Show right outputs panel
  // Step Settings panel is always shown
}
```

### Panel Layouts

1. **Single Panel**: Only Step Settings (e.g., Schedule Trigger)
2. **Two Panels**: Step Settings + one other panel
3. **Three Panels**: All panels shown (e.g., HTTPS Step)

The modal automatically adjusts its grid layout based on which panels are visible.

## Examples

### Schedule Trigger Node

- Only shows Step Settings panel
- Used for nodes that don't need inputs from other steps or don't produce complex outputs

### HTTPS Step Node

- Shows all three panels
- Inputs panel shows available variables from previous workflow steps
- Step Settings shows HTTP configuration (URL, method, headers, etc.)
- Outputs panel shows the expected response schema

### IGPT Node

- Shows Inputs + Step Settings + Outputs
- Common for processing nodes that consume workflow data and produce structured output

## Usage

```tsx
<StepConfigurationModal
  isOpen={isOpen}
  onClose={onClose}
  step={step} // Contains panel visibility flags
  initialValues={values}
  nodeId={nodeId}
/>
```

The modal will automatically render the appropriate panels based on the step configuration.
