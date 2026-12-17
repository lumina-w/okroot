import { Check, Trash2, X } from "lucide-react";
import { Button } from "#ui/atoms/Button";
import { Sheet } from "#ui/organisms/Sheet";

interface ConfirmSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  isPending?: boolean;
  onConfirm: () => void | Promise<void>;
}

/** Reusable confirmation modal built on top of `Sheet` for irreversible or critical actions. */
export function ConfirmSheet({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  destructive = false,
  isPending = false,
  onConfirm,
}: ConfirmSheetProps) {
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!isPending) onOpenChange(next);
      }}
      title={title}
      description={description}
    >
      <div className="flex flex-row gap-2.5 pt-2">
        <Button
          type="button"
          variant="secondary"
          fullWidth
          disabled={isPending}
          onClick={() => onOpenChange(false)}
          icon={<X size={18} strokeWidth={1.8} aria-hidden="true" />}
        >
          {cancelLabel}
        </Button>
        <Button
          type="button"
          variant={destructive ? "destructive" : "primary"}
          fullWidth
          disabled={isPending}
          onClick={() => void onConfirm()}
          icon={
            destructive ? (
              <Trash2 size={18} strokeWidth={1.8} aria-hidden="true" />
            ) : (
              <Check size={18} strokeWidth={1.8} aria-hidden="true" />
            )
          }
        >
          {confirmLabel}
        </Button>
      </div>
    </Sheet>
  );
}
