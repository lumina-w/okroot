// Root — Shopping list types.
//
// Canonical resource: GET/POST /recipes/shopping-list/items/,
// PATCH/DELETE /recipes/shopping-list/items/:id/ (owned by recipesApi's
// mutations — see shopping/hooks/useShoppingItems.ts). The backend field is
// `bought`; the UI domain maps it to `checked`.

/**
 * Valid item categories (normalized: lowercase, no accents).
 * NOTE: must match the backend's allowed set — confirm with backend.
 */
export const SHOPPING_CATEGORIES = [
  "granos",
  "proteinas",
  "verduras",
  "frutas",
  "lacteos",
  "condimentos",
  "bebidas",
  "snacks",
  "otros",
] as const;

export type ShoppingCategory = (typeof SHOPPING_CATEGORIES)[number];

/** A single parsed + validated CSV row (pre-persistence). */
export interface ShoppingCsvRow {
  name: string;
  quantity: number;
  unit: string;
  category: ShoppingCategory;
}

export interface ShoppingCsvParseResult {
  rows: ShoppingCsvRow[];
  /** Human-readable validation errors, one per problem (line-numbered). */
  errors: string[];
}

/** GET /recipes/shopping-list/items/ item shape (envelope-tolerant, backend/snake_case). */
export interface ShoppingItemBackend {
  id: number;
  name: string;
  quantity?: number | string | null;
  unit?: string | null;
  category?: string | null;
  bought?: boolean;
  idempotency_key?: string | null;
}

/**
 * Domain-level (camelCase) shape of a persisted shopping item, resolved from
 * `ShoppingItemBackend` by `mapShoppingItem` in mappers/shoppingMapper.ts —
 * the only conversion point. Field-for-field identical to recipes'
 * `ShoppingListItem`, since both come from the same backend resource.
 */
export interface ShoppingItem {
  id: number;
  name: string;
  quantity: number;
  unit: string;
  category: string;
  checked: boolean;
  /** Key the item was created with; queued changes find it by this. */
  idempotencyKey?: string | null;
}

/**
 * `ShoppingItem` annotated with weekly-rotation metadata by
 * lib/shoppingRotation.ts#annotateRotation. Rotation is a purely
 * client-side display concern — the backend doesn't return these fields.
 */
export interface ShoppingItemWithRotation extends ShoppingItem {
  /** True when the item belongs to a multi-item rotation group. */
  isRotative: boolean;
  /** Position within its rotation group (0-based). */
  rotationIndex: number;
  /** Group key items rotate within (defaults to category). */
  rotationGroup: string;
}
