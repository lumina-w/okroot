import { Camera, Crown, ImagePlus } from "lucide-react";

import { Button, Progress } from "@/shared/ui";
import { purchasesEnabled } from "@/shared/lib/platform";

interface ScannerQuota {
  isPro: boolean;
  used: number;
  limit: number;
}

interface ScannerEmptyStateProps {
  atFreeLimit: boolean;
  onOpenCamera: () => void;
  onOpenUpload: () => void;
  onUpgrade: () => void;
  quota?: ScannerQuota;
}

const CORNER = "absolute h-[26px] w-[26px] border-action";

/** Idle call-to-action shown before the first scan of the session. */
export function ScannerEmptyState({
  atFreeLimit,
  onOpenCamera,
  onOpenUpload,
  onUpgrade,
  quota,
}: ScannerEmptyStateProps) {
  return (
    <div className="flex flex-col gap-[18px] rounded-surface border border-border bg-surface p-5">
      <button
        type="button"
        onClick={onOpenCamera}
        disabled={atFreeLimit}
        aria-label="Fotografiar la etiqueta"
        className="relative flex h-[220px] flex-col items-center justify-center gap-3 rounded-control border-2 border-dashed border-border-accent bg-accent-subtle text-accent transition-[background-color,border-color,transform] duration-200 hover:border-action hover:bg-accent-muted active:scale-[0.99] disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
      >
        <span
          aria-hidden="true"
          className={`${CORNER} left-[18px] top-[18px] rounded-tl-[10px] border-l-[3px] border-t-[3px]`}
        />
        <span
          aria-hidden="true"
          className={`${CORNER} right-[18px] top-[18px] rounded-tr-[10px] border-r-[3px] border-t-[3px]`}
        />
        <span
          aria-hidden="true"
          className={`${CORNER} bottom-[18px] left-[18px] rounded-bl-[10px] border-b-[3px] border-l-[3px]`}
        />
        <span
          aria-hidden="true"
          className={`${CORNER} bottom-[18px] right-[18px] rounded-br-[10px] border-b-[3px] border-r-[3px]`}
        />
        <span
          aria-hidden="true"
          className="grid h-16 w-16 place-items-center rounded-full bg-action text-on-action shadow-action"
        >
          <Camera size={28} strokeWidth={1.8} />
        </span>
        <span className="font-display text-[20px] font-bold tracking-[-0.02em] text-fg">
          Fotografía la etiqueta
        </span>
        <span className="font-body text-label-md text-fg-muted">
          La lista de ingredientes, bien enfocada
        </span>
      </button>

      <div className="flex gap-2.5">
        <Button
          variant="secondary"
          onClick={onOpenUpload}
          disabled={atFreeLimit}
          className="flex-1 whitespace-nowrap px-3"
          icon={<ImagePlus size={18} strokeWidth={1.8} aria-hidden="true" />}
        >
          Subir imagen
        </Button>
        <Button
          variant="primary"
          onClick={onOpenCamera}
          disabled={atFreeLimit}
          className="flex-1 whitespace-nowrap px-3"
          icon={<Camera size={18} strokeWidth={1.8} aria-hidden="true" />}
        >
          Tomar foto
        </Button>
      </div>

      <p className="m-0 text-center font-body text-eyebrow font-normal normal-case tracking-normal text-fg-subtle">
        .jpg, .png o .webp · máx. 5MB
      </p>

      {atFreeLimit && purchasesEnabled() && (
        <Button
          variant="secondary"
          onClick={onUpgrade}
          icon={<Crown size={18} strokeWidth={1.8} aria-hidden="true" />}
        >
          Mejorar a Pro para escaneos ilimitados
        </Button>
      )}

      {quota && (
        <div
          className="flex flex-col gap-1.5"
          aria-label="Escaneos usados este mes"
        >
          <div className="flex justify-between font-body text-label-md">
            <span className="text-fg-muted">
              {quota.isPro ? "Plan Pro" : "Plan gratuito"}
            </span>
            <span className="font-semibold text-fg">
              {quota.isPro
                ? "Escaneos ilimitados"
                : `${quota.used} de ${quota.limit} escaneos este mes`}
            </span>
          </div>
          <Progress
            value={
              quota.isPro
                ? 100
                : quota.limit > 0
                  ? (quota.used / quota.limit) * 100
                  : 0
            }
            height={6}
            label="Escaneos usados"
          />
        </div>
      )}
    </div>
  );
}
