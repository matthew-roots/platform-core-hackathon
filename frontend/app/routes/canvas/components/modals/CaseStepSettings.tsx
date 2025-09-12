// import { DynamicField } from "./DynamicField";
import { CaseNodeCases } from "../../types";
import { CustomNode } from "../nodes";
import type {
  InputField,
  Step,
  StepConfigurationValues,
  ValidationError,
} from "./types";

interface CaseStepSettingsProps {
  step: Step;
  nodeId: string;
  inputs: InputField[];
  values: StepConfigurationValues;
  onFieldChange: (fieldName: string, value: string | number | boolean) => void;
  getFieldError: (fieldName: string) => ValidationError | undefined;
  currentNode?: CustomNode | null | undefined;
}

export function CaseStepSettings({
  step,
  nodeId,
  inputs,
  values,
  onFieldChange,
  getFieldError,
  currentNode,
}: CaseStepSettingsProps) {
  const cases = (currentNode?.data.cases || []) as CaseNodeCases;

  const splitConditionNameIntoParts = (condition: string) => {
    let updateStr = condition;
    updateStr = updateStr.replace("${ ", "");
    updateStr = updateStr.replace(" }", "");
    const conditionParts = updateStr.split(" ");
    const { 0: operand1, 1: operator, 2: operand2 } = conditionParts;
    return {
      operand1: operand1.trim() || "",
      operator: operator.trim() || "",
      operand2: JSON.parse(operand2.trim()) || "",
    };
  };

  const ConditionDisplay = ({
    name,
    condition,
  }: {
    name: string;
    condition: string;
  }) => {
    const { operand1, operator, operand2 } =
      splitConditionNameIntoParts(condition);
    return (
      <div className="border border-gray-200 p-4 rounded">
        <h5 className="font-medium">{name}</h5>
        <div className="mt-2 flex items-center justify-between gap-2">
          <span className="text-sm text-gray-500">{operand1}</span>
          <span className="text-sm text-gray-500">{operator}</span>
          <span className="text-sm text-gray-500">{operand2}</span>
        </div>
        <div></div>
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b border-gray-200">
        <h3 className="text-sm font-medium text-gray-900 uppercase tracking-wide">
          Step Settings
        </h3>
      </div>
      <div className="flex-1 overflow-y-auto p-4">
        <div className="space-y-6">
          <h4>Rules</h4>
          <div className="space-y-4">
            {cases.map((caseItem, index) => (
              <ConditionDisplay
                key={index}
                name={caseItem.caseName}
                condition={caseItem.condition}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
