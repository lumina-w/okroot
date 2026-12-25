import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Check, LogIn, X } from "lucide-react";

import { Button } from "@/shared/ui";
import { usePageTitle } from "@/shared/lib/usePageTitle";
import { authApi } from "@/features/auth/api/authApi";
import { useRefreshUser } from "@/features/auth/hooks/useRefreshUser";

type ConfirmationState = "loading" | "success" | "error";

export default function ConfirmEmailPage() {
  usePageTitle("Confirmar email");
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const refreshUser = useRefreshUser();
  const [state, setState] = useState<ConfirmationState>("loading");

  useEffect(() => {
    const uid = params.get("uid");
    const token = params.get("token");
    if (!uid || !token) {
      setState("error");
      return;
    }

    void authApi
      .confirmEmail({ uid, token })
      .then(() => {
        setState("success");
        // The email is confirmed even if this refresh fails.
        refreshUser().catch(() => undefined);
      })
      .catch(() => setState("error"));
  }, [params, refreshUser]);

  const success = state === "success";
  const loading = state === "loading";

  return (
    <div className="screen flex min-h-dvh flex-col items-center gap-5 px-6 pb-8 pt-24 text-center">
      <span
        className={`grid h-20 w-20 place-items-center rounded-full ${
          loading
            ? "bg-accent-muted"
            : success
              ? "bg-gradient-featured text-on-action shadow-featured"
              : "bg-danger-subtle text-danger"
        }`}
        aria-hidden="true"
      >
        {loading ? (
          <span className="h-9 w-9 animate-spin rounded-full border-4 border-surface border-t-action" />
        ) : success ? (
          <Check size={36} strokeWidth={2.2} />
        ) : (
          <X size={34} strokeWidth={2.2} />
        )}
      </span>
      <h1 className="m-0 font-display text-display-md font-extrabold text-fg">
        {loading
          ? "Confirmando tu correo…"
          : success
            ? "Correo confirmado."
            : "No pudimos confirmar tu correo."}
      </h1>
      <p className="m-0 max-w-[30ch] font-body text-body-md text-fg-muted">
        {loading
          ? "Estamos validando tu enlace."
          : success
            ? "Tu cuenta ya está activa."
            : "El enlace puede haber expirado o no ser válido."}
      </p>
      {!loading && (
        <Button
          size="lg"
          onClick={() => navigate("/login")}
          icon={<LogIn size={18} strokeWidth={1.8} aria-hidden="true" />}
        >
          Ir a iniciar sesión
        </Button>
      )}
    </div>
  );
}
