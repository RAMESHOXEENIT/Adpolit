import * as React from "react";

import { cn } from "@/lib/utils";

interface DoughnutChartProps {
  value: number;
  label: string;
  color?: string;
  size?: number;
  strokeWidth?: number;
}

const DEFAULT_COLOR = "text-indigo-600";

/**
 * Reusable SVG donut chart for displaying a 0-100 score.
 * Animated stroke-dashoffset on mount.
 */
export function DoughnutChart({
  value,
  label,
  color = DEFAULT_COLOR,
  size = 100,
  strokeWidth = 8,
}: DoughnutChartProps) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (value / 100) * circumference;
  const cx = size / 2;
  const cy = size / 2;
  const fontSize = size / 5;

  return (
    <div className="flex flex-col items-center justify-center">
      <svg
        width={size}
        height={size}
        className={cn("transform -rotate-90 transition-all duration-1000 ease-out", color)}
      >
        <circle
          cx={cx}
          cy={cy}
          r={radius}
          fill="none"
          stroke="muted/20"
          strokeWidth={strokeWidth}
          className="text-muted"
        />
        <circle
          cx={cx}
          cy={cy}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          className="text-current"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 1s ease-out" }}
        />
      </svg>
      <div className="mt-2 text-center">
        <span className={cn("text-lg font-bold text-foreground", color)}>
          {value}
        </span>
        <p className="text-xs text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}