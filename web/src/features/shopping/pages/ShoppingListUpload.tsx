import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { BackButton, StickyBar, Toast, type ToastMessage } from "@/shared/ui";
import { UploadForm } from "@/features/shopping/components/UploadForm";
import { useShoppingItems } from "@/features/shopping/hooks/useShoppingItems";
import { connectivityManager } from "@/shared/connectivity/connectivity";
import { downloadShoppingTemplate } from "@/features/shopping/lib/shoppingCsv";
import { usePageTitle } from "@/shared/lib/usePageTitle";
import type { ShoppingCsvRow } from "@/features/shopping/types/shopping";

export default function ShoppingListUpload() {
  usePageTitle("Subir lista");
  const navigate = useNavigate();
  const { addItems } = useShoppingItems();
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const handleSubmit = async (rows: ShoppingCsvRow[]) => {
    if (rows.length === 0) return;
    setSubmitting(true);
    try {
      const n = await addItems(rows);
      const offline = !connectivityManager.isOnline();
      setToast({
        message: offline
          ? `${n} items guardados. Se subirán al reconectar.`
          : `${n} items agregados a la lista.`,
        variant: "success",
      });
      setTimeout(() => navigate("/shopping-list", { replace: true }), 900);
    } catch {
      setToast({
        message: "No se pudieron agregar los items. Prueba de nuevo.",
        variant: "error",
      });
      setSubmitting(false);
    }
  };

  return (
    <div className="screen min-h-dvh pb-[120px]">
      <StickyBar left={<BackButton to="/shopping-list" label="Mi lista" />} />
      <div className="flex flex-col gap-[18px] px-5 pt-3">

        <div className="flex flex-col gap-2">
          <h1 className="m-0 font-display text-display-sm font-extrabold text-fg">
            Sube tu lista
          </h1>
          <p className="m-0 font-body text-body-md text-fg-muted">
            Un CSV con tus ítems. Validamos formato, cantidades y categorías
            antes de agregarlos.
          </p>
        </div>

        <UploadForm onSubmit={handleSubmit} submitting={submitting} />

        <div className="flex flex-col gap-2 rounded-surface border border-border bg-surface px-[18px] py-4">
          <div className="flex items-center justify-between">
            <span className="font-body text-eyebrow font-semibold uppercase leading-none tracking-[0.08em] text-fg-muted">
              Formato de ejemplo
            </span>
            <button
              type="button"
              onClick={downloadShoppingTemplate}
              className="rounded-full font-body text-label-md font-semibold text-action hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              Descargar plantilla
            </button>
          </div>
          <pre className="m-0 whitespace-pre-wrap font-mono text-eyebrow font-normal normal-case leading-[1.6] tracking-normal text-fg-muted">
            {`name, quantity, unit, category
"arroz blanco", 2, kg, granos
"huevo", 12, unidad, proteinas`}
          </pre>
        </div>
      </div>

      {toast && <Toast {...toast} onDismiss={() => setToast(null)} />}
    </div>
  );
}
