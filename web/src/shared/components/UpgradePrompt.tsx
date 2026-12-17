import { useNavigate } from "react-router-dom";
import { Check, Crown } from "lucide-react";

import { Button, Sheet } from "@/shared/ui";
import { purchasesEnabled } from "@/shared/lib/platform";

interface UpgradePromptProps {
  open: boolean;
  onClose: () => void;
  /** Body copy — defaults to the scan-limit message. */
  message?: string;
  title?: string;
}

const DEFAULT_TITLE = "Llegaste al límite";
const DEFAULT_MESSAGE =
  "Alcanzaste los 30 escaneos mensuales del plan Free. Mejora a Pro para escaneos ilimitados.";
// Native app: no purchase flow, so no call to upgrade.
const NATIVE_MESSAGE =
  "Alcanzaste los 30 escaneos mensuales del plan Free. Tu cupo se renueva el próximo mes.";

/**
 * Sheet nudging non-Pro users to upgrade (e.g. after the monthly scan limit).
 * Routes to /upgrade; never blocks the rest of the app once dismissed. In the
 * native app it only informs: there is no purchase flow there.
 */
export function UpgradePrompt({
  open,
  onClose,
  message,
  title,
}: UpgradePromptProps) {
  const navigate = useNavigate();
  const canPurchase = purchasesEnabled();

  return (
    <Sheet
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      title={title ?? DEFAULT_TITLE}
    >
      <div className="flex items-start gap-3">
        <span
          className="grid h-11 w-11 shrink-0 place-items-center rounded-surface bg-accent-subtle text-action"
          aria-hidden="true"
        >
          <Crown size={22} strokeWidth={1.8} />
        </span>
        <p className="m-0 font-body text-body-sm text-fg-muted">
          {message ?? (canPurchase ? DEFAULT_MESSAGE : NATIVE_MESSAGE)}
        </p>
      </div>

      {canPurchase ? (
        <div className="flex flex-col gap-2">
          <Button
            variant="primary"
            icon={<Crown size={18} strokeWidth={1.8} aria-hidden="true" />}
            onClick={() => {
              onClose();
              navigate("/upgrade");
            }}
          >
            Mejorar a Pro
          </Button>
          <button
            type="button"
            onClick={onClose}
            className="h-11 rounded-full font-body text-body-md font-semibold text-fg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            Ahora no
          </button>
        </div>
      ) : (
        <Button
          variant="primary"
          onClick={onClose}
          icon={<Check size={18} strokeWidth={1.8} aria-hidden="true" />}
        >
          Entendido
        </Button>
      )}
    </Sheet>
  );
}
