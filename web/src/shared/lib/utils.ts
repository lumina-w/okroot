import type { User } from "@/shared/types";

export { cn } from "@okroot/ui";

export function getConditionsFromUser(user: User | null | undefined): string[] {
  if (!user) return [];
  const conditions: string[] = [];
  if (user.isCeliaca) conditions.push("Sin TACC");
  if (user.isDiabetica) conditions.push("Diabético");
  if (user.isLactosa) conditions.push("Sin Lactosa");
  return conditions;
}
