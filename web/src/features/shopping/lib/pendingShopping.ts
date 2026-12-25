import { mapShoppingItem } from "@/features/shopping/mappers/shoppingMapper";
import type {
  ShoppingItem,
  ShoppingItemBackend,
} from "@/features/shopping/types/shopping";
import type { PendingOp } from "@/shared/types/sync";

/** Identifies an item by its server id, its create's key, or both. */
export interface ItemRef {
  backendId?: number;
  key?: string | null;
}

export function targetsItem(
  op: PendingOp,
  { backendId, key }: ItemRef,
): boolean {
  return (
    (backendId !== undefined && op.payload.backend_id === backendId) ||
    (!!key && op.payload.idempotency_key === key)
  );
}

/** Edits only: later ops of the item depend on its create. */
export const editsItem = (op: PendingOp, ref: ItemRef): boolean =>
  op.payload.op === "update" && targetsItem(op, ref);

const refOf = (item: ShoppingItem): ItemRef => ({
  backendId: item.id,
  key: item.idempotencyKey,
});

const FIELDS = {
  name: "name",
  quantity: "quantity",
  unit: "unit",
  category: "category",
  bought: "checked",
} as const satisfies Partial<
  Record<keyof ShoppingItemBackend, keyof ShoppingItem>
>;

export function patchItem(
  item: ShoppingItem,
  payload: Record<string, unknown>,
): ShoppingItem {
  const mapped = mapShoppingItem(payload as unknown as ShoppingItemBackend);
  const changes = Object.entries(FIELDS)
    .filter(([field]) => field in payload)
    .map(([, name]) => [name, mapped[name]]);
  return { ...item, ...Object.fromEntries(changes) };
}

/** An item that only exists in the queue, under a temporary negative id. */
export function itemFromCreateOp(
  opId: number,
  payload: Record<string, unknown>,
): ShoppingItem {
  return mapShoppingItem({
    ...(payload as unknown as ShoppingItemBackend),
    id: -opId,
  });
}

/** Draws the queued changes on the list. Safe to repeat. */
export function applyPendingItems(
  items: ShoppingItem[],
  ops: PendingOp[],
): ShoppingItem[] {
  return ops.reduce((list, op) => {
    if (op.type !== "shopping" || op.id === undefined) return list;
    if (op.payload.op === "create") {
      const known = list.some((i) => targetsItem(op, refOf(i)));
      return known ? list : [...list, itemFromCreateOp(op.id, op.payload)];
    }
    if (op.payload.op === "delete")
      return list.filter((i) => !targetsItem(op, refOf(i)));
    return list.map((i) =>
      targetsItem(op, refOf(i)) ? patchItem(i, op.payload) : i,
    );
  }, items);
}
