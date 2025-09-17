import { workflowBuilder, Specification } from "@serverlessworkflow/sdk";
import type { RawDsl, DslTask } from "./types";

/**
 * Manually parses the custom DSL format from the backend into our standardized DslTask array.
 *
 * @param source The raw custom DSL object from the API.
 * @returns A promise resolving to an array of DslTask objects.
 */
export async function parseAndValidate(source: RawDsl): Promise<DslTask[]> {
  if (!source?.configuration?.do) {
    throw new Error('Invalid DSL format: "configuration.do" array not found.');
  }

  const tasks: DslTask[] = source.configuration.do.map((taskObject) => {
    const taskName = Object.keys(taskObject)[0];
    const taskDefinition = taskObject[taskName];

    let taskType: DslTask["type"];

    if ("call" in taskDefinition) {
      taskType = "Call";
    } else if ("set" in taskDefinition) {
      taskType = "Set";
    } else if ("run" in taskDefinition) {
      taskType = "Run";
    } else {
      throw new Error(`Unknown task type for task: "${taskName}"`);
    }

    const newTask: DslTask = {
      name: taskName,
      type: taskType,
      ...taskDefinition,
    };

    return newTask;
  });

  return tasks;
}

/**
 * Serializes an array of DslTask objects into a Serverless Workflow definition object.
 *
 * @param tasks The array of DslTask objects from our state machine.
 * @returns A Serverless Workflow definition object.
 */
export function serializeTasks(
  tasks: DslTask[],
): RawDsl["configuration"]["do"] {}
