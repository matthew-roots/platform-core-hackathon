import { setup, assign } from "xstate";
import { DslTask } from "@/lib/dsl/types";

interface DslMachineContext {
  tasks: DslTask[];
}

type DslMachineEvent =
  | { type: "SET_TASKS"; tasks: DslTask[] }
  | { type: "RESET" }
  | { type: "ADD_TASK"; task: DslTask; index?: number }
  | { type: "UPDATE_TASK"; taskId: string; updates: Partial<DslTask> }
  | { type: "DELETE_TASK"; taskId: string };

export const dslMachine = setup({
  types: {} as {
    context: DslMachineContext;
    events: DslMachineEvent;
  },
}).createMachine({
  id: "dslStore",
  initial: "idle",
  context: {
    tasks: [],
  },
  states: {
    idle: {
      on: {
        SET_TASKS: {
          target: "ready",
          actions: assign({
            tasks: ({ event }) => event.tasks,
          }),
        },
      },
    },
    ready: {
      on: {
        SET_TASKS: {
          actions: assign({
            tasks: ({ event }) => event.tasks,
          }),
        },
        RESET: {
          target: "idle",
          actions: assign({
            tasks: [],
          }),
        },
        ADD_TASK: {
          actions: assign({
            tasks: ({ context, event }) => {
              const newTasks = [...context.tasks];
              if (event.index !== undefined) {
                newTasks.splice(event.index, 0, event.task);
              } else {
                newTasks.push(event.task);
              }
              return newTasks;
            },
          }),
        },
        UPDATE_TASK: {
          actions: assign({
            tasks: ({ context, event }) =>
              context.tasks.map((task) =>
                task.name === event.taskId
                  ? { ...task, ...event.updates }
                  : task,
              ),
          }),
        },
        DELETE_TASK: {
          actions: assign({
            tasks: ({ context, event }) =>
              context.tasks.filter((task) => task.name !== event.taskId),
          }),
        },
      },
    },
  },
});
