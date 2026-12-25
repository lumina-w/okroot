import type {
  ShoppingItem,
  ShoppingItemBackend,
} from "@/features/shopping/types/shopping";

/** The only conversion point between the backend contract and the UI's domain type. */
export function mapShoppingItem(b: ShoppingItemBackend): ShoppingItem {
  return {
    id: b.id,
    name: b.name,
    quantity: Number(b.quantity ?? 0),
    unit: b.unit ?? "",
    category: b.category ?? "otros",
    checked: b.bought ?? false,
    idempotencyKey: b.idempotency_key ?? null,
  };
}

export function mapShoppingItems(items: ShoppingItemBackend[]): ShoppingItem[] {
  return items.map(mapShoppingItem);
}
