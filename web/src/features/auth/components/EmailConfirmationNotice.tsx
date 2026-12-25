import { useState } from "react";
import { MailCheck } from "lucide-react";

import { Alert, Button } from "@/shared/ui";
import { apiErrorDetail, isApiError } from "@/shared/api";
import { authApi } from "@/features/auth/api/authApi";
import { useRefreshUser } from "@/features/auth/hooks/useRefreshUser";
import { useAuthStore } from "@/features/auth/stores/auth";

type NoticeStatus = "idle" | "sending" | "sent" | "verified" | "error";

function resendErrorMessage(err: unknown): string {
  if (isApiError(err)) {
    if (err.status === 429)
      return "Alcanzaste el límite de correos por ahora. Intenta de nuevo en una hora.";
    if (err.status === 0)
      return "No pudimos conectar con el servidor. Revisa tu conexión e intenta de nuevo.";
    const detail = apiErrorDetail(err);
    if (err.status === 502 && detail) return detail;
  }
  return "No pudimos enviar el correo. Intenta de nuevo en unos minutos.";
}

/** Asks for the email confirmation. It informs and never blocks the app. */
export function EmailConfirmationNotice() {
  const email = useAuthStore((s) => s.user?.email);
  const isUnverified = useAuthStore((s) => s.user?.isEmailVerified === false);
  const refreshUser = useRefreshUser();
  const [status, setStatus] = useState<NoticeStatus>("idle");
  const [error, setError] = useState<string | null>(null);

  const handleResend = async () => {
    setStatus("sending");
    setError(null);
    try {
      const { sent } = await authApi.resendConfirmation();
      setStatus(sent ? "sent" : "verified");
      if (!sent) refreshUser().catch(() => undefined);
    } catch (err) {
      setError(resendErrorMessage(err));
      setStatus("error");
    }
  };

  if (status === "verified")
    return <Alert variant="success">Tu correo ya está confirmado.</Alert>;
  if (!isUnverified) return null;
  if (status === "sent")
    return (
      <Alert variant="success">
        Enviamos un nuevo enlace a {email}. Revisa también la carpeta de spam.
      </Alert>
    );

  return (
    <div className="flex flex-col gap-2.5">
      <Alert variant="info">
        Tu correo {email} está pendiente de confirmación. Abre el enlace del
        correo de confirmación o pide uno nuevo.
      </Alert>
      {error && <Alert variant="destructive">{error}</Alert>}
      <Button
        variant="secondary"
        onClick={() => void handleResend()}
        disabled={status === "sending"}
        aria-busy={status === "sending"}
        icon={<MailCheck size={18} strokeWidth={1.8} aria-hidden="true" />}
      >
        {status === "sending" ? "Enviando…" : "Reenviar correo"}
      </Button>
    </div>
  );
}
