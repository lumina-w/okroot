import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, Check, LogIn, Mail, RotateCcw } from "lucide-react";

import { Alert, BackButton, Button, Input, PasswordInput, StickyBar } from "@/shared/ui";
import { usePageTitle } from "@/shared/lib/usePageTitle";
import { authApi } from "@/features/auth/api/authApi";
import { isApiError } from "@/shared/api";

const requestSchema = z.object({
  email: z.string().email("Ingresa un email válido"),
});

const confirmSchema = z
  .object({
    password: z.string().min(8, "Mínimo 8 caracteres"),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Las contraseñas no coinciden",
    path: ["confirmPassword"],
  });

type RequestFormData = z.infer<typeof requestSchema>;
type ConfirmFormData = z.infer<typeof confirmSchema>;

export default function ResetPasswordPage() {
  usePageTitle("Recuperar contraseña");
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const uid = searchParams.get("uid");
  const token = searchParams.get("token");
  const isConfirming = Boolean(uid && token);
  const hasIncompleteLink = Boolean(uid || token) && !isConfirming;
  const [sent, setSent] = useState(false);
  const [sentEmail, setSentEmail] = useState("");
  const [resetComplete, setResetComplete] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register: registerRequest,
    handleSubmit: handleRequestSubmit,
    formState: { errors: requestErrors, isSubmitting: isRequesting },
  } = useForm<RequestFormData>({ resolver: zodResolver(requestSchema) });

  const {
    register: registerConfirm,
    handleSubmit: handleConfirmSubmit,
    formState: { errors: confirmErrors, isSubmitting: isConfirmingRequest },
  } = useForm<ConfirmFormData>({ resolver: zodResolver(confirmSchema) });

  const onRequest = async (data: RequestFormData) => {
    setServerError(null);
    try {
      await authApi.passwordReset({ email: data.email });
      setSentEmail(data.email);
      setSent(true);
    } catch (error) {
      setServerError(
        isApiError(error) ? error.message : "No pudimos enviar el enlace.",
      );
    }
  };

  const onConfirm = async (data: ConfirmFormData) => {
    if (!uid || !token) return;
    setServerError(null);
    try {
      await authApi.passwordResetConfirm({
        uid,
        token,
        new_password: data.password,
      });
      setResetComplete(true);
    } catch (error) {
      setServerError(
        isApiError(error)
          ? error.message
          : "No pudimos restablecer la contraseña.",
      );
    }
  };

  const H1 = "m-0 font-display text-display-lg font-extrabold text-fg";
  const LEAD = "m-0 font-body text-body-lg text-fg-muted";
  const OkCircle = (
    <span
      className="grid h-[72px] w-[72px] place-items-center rounded-full bg-success-subtle text-success"
      aria-hidden="true"
    >
      <Check size={34} strokeWidth={2} />
    </span>
  );

  return (
    <div className="screen flex min-h-dvh flex-col gap-6 px-6 pb-8">
      <StickyBar
        className="mx-0"
        left={<BackButton to="/login" label="Volver" />}
      />

      {hasIncompleteLink ? (
        <div className="flex flex-col gap-5">
          <Alert>El enlace de recuperación está incompleto.</Alert>
          <Button
            size="lg"
            onClick={() => navigate("/reset-password")}
            icon={<RotateCcw size={18} strokeWidth={1.8} aria-hidden="true" />}
          >
            Solicitar otro enlace
          </Button>
        </div>
      ) : isConfirming && !resetComplete ? (
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-2.5">
            <h1 className={H1}>Crea una contraseña nueva.</h1>
            <p className={LEAD}>
              Usa al menos 8 caracteres y guárdala en un lugar seguro.
            </p>
          </div>

          <form
            onSubmit={handleConfirmSubmit(onConfirm)}
            noValidate
            className="flex flex-col gap-3.5"
            aria-label="Formulario para crear una contraseña nueva"
          >
            <PasswordInput
              label="Contraseña nueva"
              placeholder="Mínimo 8 caracteres"
              autoComplete="new-password"
              error={confirmErrors.password?.message}
              {...registerConfirm("password")}
            />
            <PasswordInput
              label="Confirmar contraseña"
              placeholder="Repite la contraseña"
              autoComplete="new-password"
              error={confirmErrors.confirmPassword?.message}
              {...registerConfirm("confirmPassword")}
            />
            {serverError ? <Alert>{serverError}</Alert> : null}
            <Button
              type="submit"
              size="lg"
              className="mt-2"
              disabled={isConfirmingRequest}
              aria-busy={isConfirmingRequest}
              icon={<Check size={18} strokeWidth={1.8} aria-hidden="true" />}
            >
              {isConfirmingRequest ? "Guardando…" : "Guardar contraseña"}
            </Button>
          </form>
        </div>
      ) : resetComplete ? (
        <div
          className="flex animate-verdict-in flex-col gap-5"
          role="status"
          aria-live="polite"
        >
          {OkCircle}
          <div className="flex flex-col gap-2.5">
            <h1 className={H1}>Contraseña actualizada.</h1>
            <p className={LEAD}>
              Ya puedes iniciar sesión con tu contraseña nueva.
            </p>
          </div>
          <Button
            size="lg"
            onClick={() => navigate("/login")}
            icon={<LogIn size={18} strokeWidth={1.8} aria-hidden="true" />}
          >
            Iniciar sesión
          </Button>
        </div>
      ) : !sent ? (
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-2.5">
            <h1 className={H1}>Recupera tu contraseña.</h1>
            <p className={LEAD}>
              Escribe tu correo y te enviamos un enlace para crear una nueva.
            </p>
          </div>

          <form
            onSubmit={handleRequestSubmit(onRequest)}
            noValidate
            className="flex flex-col gap-6"
            aria-label="Formulario de recuperación de contraseña"
          >
            <Input
              label="Correo"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="tu@correo.com"
              error={requestErrors.email?.message}
              {...registerRequest("email")}
            />

            {serverError ? <Alert>{serverError}</Alert> : null}

            <Button
              type="submit"
              size="lg"
              disabled={isRequesting}
              aria-busy={isRequesting}
              icon={<Mail size={18} strokeWidth={1.8} aria-hidden="true" />}
            >
              {isRequesting ? "Enviando…" : "Enviar enlace"}
            </Button>
          </form>
        </div>
      ) : (
        <div
          className="flex animate-verdict-in flex-col gap-5"
          role="status"
          aria-live="polite"
        >
          {OkCircle}
          <div className="flex flex-col gap-2.5">
            <h1 className={H1}>Revisa tu correo.</h1>
            <p className={LEAD}>
              Enviamos un enlace a{" "}
              <strong className="font-semibold text-fg">{sentEmail}</strong>.
              Si no lo ves, revisa la carpeta de spam.
            </p>
          </div>
          <Button
            variant="secondary"
            size="lg"
            onClick={() => navigate("/login")}
            icon={<ArrowLeft size={18} strokeWidth={1.8} aria-hidden="true" />}
          >
            Volver al inicio de sesión
          </Button>
        </div>
      )}
    </div>
  );
}
