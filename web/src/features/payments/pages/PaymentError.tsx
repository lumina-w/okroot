import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, RotateCcw, X } from "lucide-react";

import { MainLayout } from "@/shared/layout/MainLayout";
import { Button } from "@/shared/ui";
import { usePageTitle } from "@/shared/lib/usePageTitle";

const REASON_MESSAGE: Record<string, string> = {
  cancelled: "Cancelaste el pago. No se te cobró nada.",
  canceled: "Cancelaste el pago. No se te cobró nada.",
  failed: "No pudimos procesar el pago. Prueba con otro medio.",
  rejected: "El pago fue rechazado. Prueba con otro medio.",
};

export default function PaymentError() {
  usePageTitle("Pago no completado");
  const [params] = useSearchParams();
  const navigate = useNavigate();

  const reason = params.get("reason") ?? "";
  const message =
    REASON_MESSAGE[reason] ?? "El pago no se completó. Intenta de nuevo.";

  return (
    <MainLayout>
      <div className="flex flex-col items-center gap-5 px-6 pb-6 pt-16 text-center">
        <span
          className="grid h-20 w-20 place-items-center rounded-full bg-danger-subtle text-danger"
          aria-hidden="true"
        >
          <X size={34} strokeWidth={2.2} />
        </span>
        <div role="alert" className="flex flex-col items-center gap-5">
          <h1 className="m-0 font-display text-display-md font-extrabold text-fg">
            Pago no completado.
          </h1>
          <p className="m-0 max-w-[30ch] font-body text-body-md text-fg-muted">
            {message}
          </p>
        </div>

        <div className="flex w-full flex-col gap-2.5">
          <Button
            size="lg"
            onClick={() => navigate("/upgrade")}
            icon={<RotateCcw size={18} strokeWidth={1.8} aria-hidden="true" />}
          >
            Intentar de nuevo
          </Button>
          <Button
            size="lg"
            variant="secondary"
            onClick={() => navigate("/diary")}
            icon={<ArrowLeft size={18} strokeWidth={1.8} aria-hidden="true" />}
          >
            Volver al diario
          </Button>
        </div>
      </div>
    </MainLayout>
  );
}
