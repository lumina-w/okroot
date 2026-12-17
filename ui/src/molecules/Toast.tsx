import { Alert } from "#ui/molecules/Alert";

export type ToastVariant = "success" | "error" | "info";

export interface ToastMessage {
  message: string;
  variant?: ToastVariant;
}

interface ToastProps extends ToastMessage {
  onDismiss: () => void;
  /** Auto-dismiss delay in ms (default 2200). */
  duration?: number;
}

/**
 * Transient floating feedback backed by the unified `Alert` banner component.
 */
export function Toast({
  message,
  variant = "info",
  onDismiss,
  duration = 2200,
}: ToastProps) {
  return (
    <Alert
      variant={variant}
      placement="floating"
      autoHideMs={duration}
      onDismiss={onDismiss}
    >
      {message}
    </Alert>
  );
}
