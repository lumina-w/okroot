export function todayIsoDate(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** ISO Monday of the week containing the given date. */
export function mondayOfIso(input: string | Date = new Date()): string {
  const d =
    typeof input === "string" ? new Date(`${input}T00:00:00`) : new Date(input);
  d.setHours(0, 0, 0, 0);
  const dow = d.getDay();
  const diff = dow === 0 ? -6 : 1 - dow;
  d.setDate(d.getDate() + diff);
  return todayIsoDate(d);
}

export function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  return todayIsoDate(d);
}

/** True if `iso` is in the same ISO week (Mon–Sun) as today. */
export function isCurrentWeek(iso: string): boolean {
  return mondayOfIso(iso) === mondayOfIso();
}

const SHORT_WEEKDAYS = ["D", "L", "M", "M", "J", "V", "S"] as const;

/** Single-letter Spanish weekday initial (D..S) for an ISO date string. */
export function shortWeekdayLabel(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  return SHORT_WEEKDAYS[d.getDay()];
}
