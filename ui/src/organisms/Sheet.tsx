import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "#ui/lib/cn";

interface SheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}

export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  className,
}: SheetProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay
          className="fixed inset-0 z-40 animate-fade-in"
          style={{ background: "rgb(20 20 20 / 0.35)" }}
        />
        <Dialog.Content
          className={cn(
            "fixed bottom-0 inset-x-0 z-50 mx-auto w-full max-w-md",
            "max-h-[90dvh] overflow-y-auto overscroll-contain",
            "bg-canvas rounded-t-control outline-none",
            "flex flex-col gap-4 px-5 pt-3 pb-[34px]",
            "animate-sheet-in",
            "data-[state=closed]:animate-sheet-out",
            className,
          )}
          aria-describedby={description ? "sheet-desc" : undefined}
        >
          {/* Handle */}
          <div className="flex justify-center" aria-hidden="true">
            <div className="w-10 h-[5px] rounded-full bg-border" />
          </div>

          {/* Header */}
          <div className="flex items-center justify-between">
            <Dialog.Title className="font-display font-extrabold text-[24px] tracking-[-0.035em] text-fg m-0">
              {title}
            </Dialog.Title>
            <Dialog.Close
              className="w-10 h-10 rounded-control bg-surface border border-border grid place-items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              aria-label="Cerrar"
            >
              <X
                size={16}
                strokeWidth={2}
                color="var(--okroot-color-text-primary)"
                aria-hidden="true"
              />
            </Dialog.Close>
          </div>

          {description && (
            <p
              id="sheet-desc"
              className="font-body text-body-sm text-fg-muted m-0"
            >
              {description}
            </p>
          )}

          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
