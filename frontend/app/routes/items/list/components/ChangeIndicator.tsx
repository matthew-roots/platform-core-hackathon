import { Badge } from "@/components/base/badges/badges";
import type { ChangeType } from "../types";

interface ChangeIndicatorProps {
  type: ChangeType;
  value: string;
}

export const ChangeIndicator = ({ type, value }: ChangeIndicatorProps) => {
  const getBadgeColor = () => {
    switch (type) {
      case "increase":
        return "success";
      case "decrease":
        return "error";
      case "neutral":
      default:
        return "gray";
    }
  };

  const getIcon = () => {
    switch (type) {
      case "increase":
        return "↗";
      case "decrease":
        return "↙";
      case "neutral":
      default:
        return "→";
    }
  };

  return (
    <Badge type="color" size="sm" color={getBadgeColor()} className="gap-1">
      <span>{getIcon()}</span>
      {value}
    </Badge>
  );
};
