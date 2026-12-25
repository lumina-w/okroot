import type { BaseFood } from "@/features/market/types/market";

const MAX_SUGGESTIONS = 5;

function normalizeName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .toLowerCase();
}

export function findBaseFood(
  foods: BaseFood[],
  name: string,
): BaseFood | undefined {
  const target = normalizeName(name);
  return foods.find((f) => normalizeName(f.name) === target);
}

/** Catalog foods matching the text, without the ones already in the market. */
export function suggestFoods(
  foods: BaseFood[],
  existingNames: string[],
  text: string,
): BaseFood[] {
  const target = normalizeName(text);
  if (!target || findBaseFood(foods, text)) return [];
  const existing = new Set(existingNames.map(normalizeName));
  return foods
    .filter((f) => {
      const name = normalizeName(f.name);
      return name.includes(target) && !existing.has(name);
    })
    .slice(0, MAX_SUGGESTIONS);
}
