import { Toast } from "@/shared/ui";
import { useReactivationNoticeStore } from "@/features/auth/stores/reactivationNotice";

const VISIBLE_MS = 8000;

/** Mounted above the routes so it survives the redirects after login. */
export function AccountReactivatedToast() {
  const visible = useReactivationNoticeStore((s) => s.visible);
  const dismiss = useReactivationNoticeStore((s) => s.dismiss);
  if (!visible) return null;
  return (
    <Toast
      variant="success"
      message="Cancelamos la eliminación de tu cuenta. Si tenías Pro, la renovación sigue cancelada."
      duration={VISIBLE_MS}
      onDismiss={dismiss}
    />
  );
}
