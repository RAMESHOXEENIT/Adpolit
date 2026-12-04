export type PaidPlanId = "pro" | "agency";

export function isPaidPlan(value: string | null): value is PaidPlanId {
  return value === "pro" || value === "agency";
}
