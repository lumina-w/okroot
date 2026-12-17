import type {
  ShoppingItem,
  ShoppingItemWithRotation,
} from "@/features/shopping/types/shopping";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
/** Reference Monday (2024-01-01 was a Monday, UTC) for week counting. */
const REF_MONDAY_UTC = Date.UTC(2024, 0, 1);

/** Monotonic weekly counter since the reference Monday. */
export function currentWeekNumber(now: number = Date.now()): number {
  return Math.floor((now - REF_MONDAY_UTC) / WEEK_MS);
}

/** Index to show this week within a rotation group of `size`. Safe for any int. */
export function rotationPick(size: number, weekNumber: number): number {
  if (size <= 0) return 0;
  return ((weekNumber % size) + size) % size;
}

/**
 * Annotate items with weekly-rotation metadata, purely client-side (the
 * backend doesn't return these fields). Rule: items sharing a category form
 * a rotation group, sorted by id for a stable, reload-safe order. Groups
 * with >1 item rotate weekly (isRotative); single-item categories are
 * permanent base items.
 */
export function annotateRotation(
  items: ShoppingItem[],
): ShoppingItemWithRotation[] {
  const byCategory = new Map<string, ShoppingItem[]>();
  for (const it of items) {
    const arr = byCategory.get(it.category);
    if (arr) arr.push(it);
    else byCategory.set(it.category, [it]);
  }

  const result: ShoppingItemWithRotation[] = [];
  for (const [category, group] of byCategory) {
    const sorted = [...group].sort((a, b) => a.id - b.id);
    const isRotative = sorted.length > 1;
    sorted.forEach((it, idx) => {
      result.push({
        ...it,
        isRotative,
        rotationIndex: idx,
        rotationGroup: category,
      });
    });
  }
  return result;
}

/**
 * Items to render this week: all base items, plus exactly one item per
 * rotation group (the one whose rotationIndex matches the week pick).
 */
export function visibleItems(
  items: ShoppingItemWithRotation[],
  weekNumber: number = currentWeekNumber(),
): ShoppingItemWithRotation[] {
  const base = items.filter((i) => !i.isRotative);

  const groups = new Map<string, ShoppingItemWithRotation[]>();
  for (const it of items) {
    if (!it.isRotative) continue;
    const key = it.rotationGroup || it.category;
    const arr = groups.get(key);
    if (arr) arr.push(it);
    else groups.set(key, [it]);
  }

  const rotated: ShoppingItemWithRotation[] = [];
  for (const arr of groups.values()) {
    const sorted = [...arr].sort((a, b) => a.rotationIndex - b.rotationIndex);
    rotated.push(sorted[rotationPick(sorted.length, weekNumber)]);
  }

  return [...base, ...rotated];
}
