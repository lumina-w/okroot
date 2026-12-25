import type { PendingOp, SyncOpType } from "@/shared/types/sync";

const SUBJECT: Record<SyncOpType, string> = {
  meal: "Comida",
  health: "Registro de salud",
  shopping: "Lista de compras",
  market: "Mercado",
  favorite: "Receta favorita",
  scan: "Escaneo",
};

const ACTION: Record<string, string> = {
  create: "agregar",
  add: "agregar",
  update: "editar",
  delete: "eliminar",
  remove: "quitar",
};

/** One line that lets the user recognize a queued change. */
export function describeOp({ type, payload }: PendingOp): string {
  const action = ACTION[String(payload.op)];
  const name = payload.food_name ?? payload.name ?? payload.date;
  return [
    SUBJECT[type],
    ...(action ? [action] : []),
    ...(typeof name === "string" && name ? [name] : []),
  ].join(" · ");
}
