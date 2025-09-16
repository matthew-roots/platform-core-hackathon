export const splitConditionNameIntoParts = (condition: string) => {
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