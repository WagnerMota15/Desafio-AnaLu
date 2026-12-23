import { Loading03Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

interface SpinnerProps {
  size?: number;
  strokeWidth?: number;
  className?: string;
}

export function Spinner({
  size = 16,
  strokeWidth = 1.75,
  className = "",
}: SpinnerProps) {
  return (
    <HugeiconsIcon
      icon={Loading03Icon}
      size={size}
      strokeWidth={strokeWidth}
      aria-hidden="true"
      className={`animate-spin ${className}`.trim()}
    />
  );
}
