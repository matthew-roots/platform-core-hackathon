import { Specification } from "@serverlessworkflow/sdk";

interface BaseTask extends Specification.TaskBase {
  name: string;
}

/**
 * Specific interfaces for each task type we want to support in the editor.
 * They now automatically include all properties from TaskBase.
 */
interface CallTask extends BaseTask {
  type: "Call";
  // ... Call-specific properties
}

interface DoTask extends BaseTask {
  type: "Do";
  // ... Do-specific properties
}

interface ForTask extends BaseTask {
  type: "For";
  // ... For-specific properties
}

interface RunTask extends BaseTask {
  type: "Run";
  // ... Run-specific properties
}

interface SetTask extends BaseTask {
  type: "Set";
  // ... Set-specific properties
}

interface SwitchTask extends BaseTask {
  type: "Switch";
  // ... Switch-specific properties
}

interface TryTask extends BaseTask {
  type: "Try";
  // ... Try-specific properties
}

interface WaitTask extends BaseTask {
  type: "Wait";
  // ... Wait-specific properties
}

/**
 * A union of all supported task types. This is what we'll store in our machine's context.
 */
export type DslTask =
  | CallTask
  | DoTask
  | ForTask
  | RunTask
  | SetTask
  | SwitchTask
  | TryTask
  | WaitTask;

export interface RawDsl {
  configuration: {
    document: object;
    do: Array<{ [key: string]: any }>;
  };
  [key: string]: any;
}
