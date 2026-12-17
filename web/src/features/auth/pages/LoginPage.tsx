import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { LogIn, UserPlus } from "lucide-react";
import { Alert, BrandMark, Button, Input, PasswordInput } from "@/shared/ui";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { usePageTitle } from "@/shared/lib/usePageTitle";
import { isApiError } from "@/shared/api";
import { GoogleSignInButton } from "@/features/auth/components/GoogleSignInButton";
import { AppleSignInButton } from "@/features/auth/components/AppleSignInButton";
import { LegalLinks } from "@/shared/components/LegalLinks";
import type { AppleCredential } from "@/features/auth/lib/nativeSocialLogin";
import {
  formatDeletionDate,
  type DeletionNoticeState,
} from "@/features/auth/lib/accountDeletion";

const schema = z.object({
  email: z.string().email("Email no válido"),
  password: z.string().min(1, "La contraseña es requerida"),
});

type FormData = z.infer<typeof schema>;

export default function LoginPage() {
  usePageTitle("Iniciar sesión");
  const navigate = useNavigate();
  const location = useLocation();
  const deletionNotice = (location.state as DeletionNoticeState | null)
    ?.deletionScheduledFor;
  const {
    login,
    googleLogin,
    appleLogin,
    loginMutation,
    googleMutation,
    appleMutation,
    isLogged,
    user,
  } = useAuth();
  const isPending =
    loginMutation.isPending ||
    googleMutation.isPending ||
    appleMutation.isPending;
  const error =
    loginMutation.error ?? googleMutation.error ?? appleMutation.error;

  // Incomplete onboarding → finish it first; otherwise into the app.
  const destFor = (onboardingComplete?: boolean) =>
    onboardingComplete === false ? "/onboarding" : "/scanner";

  useEffect(() => {
    if (isLogged)
      navigate(destFor(user?.onboardingComplete), { replace: true });
  }, [isLogged, user, navigate]);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  const onSubmit = async (values: FormData) => {
    try {
      const res = await login(values);
      navigate(destFor(res.user.onboardingComplete), { replace: true });
    } catch (err) {
      if (isApiError(err) && err.fields) {
        for (const [field, msgs] of Object.entries(err.fields)) {
          if (field === "email" || field === "password") {
            setError(field, { type: "server", message: msgs[0] });
          }
        }
      }
    }
  };

  const onGoogleCredential = async (credential: string) => {
    const res = await googleLogin({ credential });
    navigate(destFor(res.user.onboardingComplete), { replace: true });
  };

  const onAppleCredential = async ({
    identityToken,
    nonce,
    name,
    authorizationCode,
  }: AppleCredential) => {
    const res = await appleLogin({
      identity_token: identityToken,
      nonce,
      name,
      authorization_code: authorizationCode,
    });
    navigate(destFor(res.user.onboardingComplete), { replace: true });
  };

  return (
    <div className="screen flex min-h-dvh flex-col gap-8 px-6 pb-9 pt-24">
      <BrandMark size={32} />

      <div className="flex flex-col gap-3">
        <h1 className="m-0 font-display text-display-lg font-extrabold text-fg">
          Bienvenid@ de vuelta.
        </h1>
        <p className="m-0 font-body text-body-lg text-fg-muted">
          Entra y sigue comiendo sin adivinar.
        </p>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="flex flex-col gap-3.5"
        aria-label="Formulario de inicio de sesión"
      >
        <Input
          label="Correo"
          type="email"
          placeholder="tu@correo.com"
          autoComplete="email"
          error={errors.email?.message}
          {...register("email")}
        />
        <PasswordInput
          label="Contraseña"
          placeholder="••••••••"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register("password")}
        />
        <Link
          to="/reset-password"
          className="self-start rounded font-body text-body-sm font-semibold text-action hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          ¿Olvidaste tu contraseña?
        </Link>

        {deletionNotice && !error && (
          <Alert variant="info">
            Tu cuenta se eliminará el{" "}
            {formatDeletionDate(new Date(deletionNotice))}. Si inicias sesión
            antes, la eliminación se cancela.
          </Alert>
        )}
        {error && <Alert variant="destructive">{error.message}</Alert>}

        <div className="flex flex-col gap-3 pt-2">
          <Button
            type="submit"
            size="lg"
            disabled={isPending}
            aria-busy={isPending}
            icon={<LogIn size={18} strokeWidth={1.8} aria-hidden="true" />}
          >
            {isPending ? "Ingresando…" : "Ingresar"}
          </Button>

          <Button
            variant="secondary"
            size="lg"
            type="button"
            onClick={() => navigate("/register")}
            icon={<UserPlus size={18} strokeWidth={1.8} aria-hidden="true" />}
          >
            Crear cuenta gratis
          </Button>
        </div>

        <div className="my-1 flex items-center gap-3" aria-hidden="true">
          <div className="h-px flex-1 bg-border" />
          <span className="font-body text-eyebrow font-semibold uppercase leading-none tracking-[0.08em] text-fg-muted">
            o
          </span>
          <div className="h-px flex-1 bg-border" />
        </div>

        <AppleSignInButton
          onCredential={onAppleCredential}
          disabled={isPending}
        />
        <GoogleSignInButton
          onCredential={onGoogleCredential}
          disabled={isPending}
        />
      </form>

      <div className="flex-1" aria-hidden="true" />
      <div className="flex flex-col items-center gap-2">
        <p className="m-0 text-center font-body text-label-md text-fg-subtle">
          Escáner con IA · Funciona offline · Hecho para tus condiciones
        </p>
        <LegalLinks />
      </div>
    </div>
  );
}
