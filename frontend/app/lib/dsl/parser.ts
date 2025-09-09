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
 * Serializes an array of DslTask objects back into the custom JSON format
 * that the backend expects.
 *
 * @param tasks The array of DslTask objects from our state machine.
 * @returns A pretty-printed JSON string of the complete custom workflow definition.
 */
export async function serialize(tasks: DslTask[]): Promise<string> {
  // This function will need to be implemented to transform DslTask[]
  // back into the original `configuration.do` structure.
  // We can tackle this when we build the editor's save functionality.
  console.log(
    "Serialize function needs implementation for custom format.",
    tasks,
  );
  return JSON.stringify(
    { message: "Serialization not yet implemented for this format." },
    null,
    2,
  );
}
