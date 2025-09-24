import { getStatusColor } from "../utils";

interface StatusDotProps {
  status: string;
}

export const StatusDot = ({ status }: StatusDotProps) => {
  return <div className={`w-2 h-2 rounded-full ${getStatusColor(status)}`} />;
};
