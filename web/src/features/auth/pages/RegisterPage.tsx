import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useNavigate } from "react-router-dom";
import { ArrowRight } from "lucide-react";

import { Alert, BackButton, Button, Input, PasswordInput, StickyBar } from "@/shared/ui";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { usePageTitle } from "@/shared/lib/usePageTitle";
import { isApiError } from "@/shared/api";
import { GoogleSignInButton } from "@/features/auth/components/GoogleSignInButton";
import { AppleSignInButton } from "@/features/auth/components/AppleSignInButton";
import { LegalLinks } from "@/shared/components/LegalLinks";
import type { AppleCredential } from "@/features/auth/lib/nativeSocialLogin";

const schema = z
  .object({
    name: z.string().min(2, "El nombre es requerido"),
    email: z.string().email("Email no válido"),
    password: z.string().min(8, "Mínimo 8 caracteres"),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Las contraseñas no coinciden",
    path: ["confirmPassword"],
  });

type FormData = z.infer<typeof schema>;

export default function RegisterPage() {
  usePageTitle("Crear cuenta");
  const navigate = useNavigate();
  const {
    register: registerUser,
    googleLogin,
    appleLogin,
    registerMutation,
    googleMutation,
    appleMutation,
  } = useAuth();
  const isPending =
    registerMutation.isPending ||
    googleMutation.isPending ||
    appleMutation.isPending;
  const error =
    registerMutation.error ?? googleMutation.error ?? appleMutation.error;

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  const onSubmit = async ({ email, password, name }: FormData) => {
    try {
      await registerUser({ email, name, password });
      navigate("/onboarding", { replace: true });
    } catch (err) {
      if (isApiError(err)) {
        if (err.fields) {
          for (const [field, msgs] of Object.entries(err.fields)) {
            if (field === "email" || field === "password" || field === "name") {
              setError(field as "email" | "password" | "name", {
                type: "server",
                message: msgs[0],
              });
            }
          }
        } else if (
          err.field === "email" ||
          err.field === "password" ||
          err.field === "name"
        ) {
          setError(err.field, { type: "server", message: err.message });
        }
      }
    }
  };

  const onGoogleCredential = async (credential: string) => {
    const res = await googleLogin({ credential });
    navigate(res.user.onboardingComplete ? "/scanner" : "/onboarding", {
      replace: true,
    });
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
    navigate(res.user.onboardingComplete ? "/scanner" : "/onboarding", {
      replace: true,
    });
  };

  return (
    <div className="screen flex min-h-dvh flex-col gap-6 px-6 pb-8">
      <StickyBar className="mx-0" left={<BackButton />} />

      <div className="flex flex-col gap-2.5">
        <h1 className="m-0 font-display text-display-lg font-extrabold text-fg">
          Crea tu cuenta.
        </h1>
        <p className="m-0 font-body text-body-lg text-fg-muted">
          Gratis. Sin tarjeta. Sin excusas.
        </p>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="flex flex-col gap-3.5"
        aria-label="Formulario de registro"
      >
        <Input
          label="Nombre"
          type="text"
          placeholder="Ana"
          autoComplete="given-name"
          error={errors.name?.message}
          {...register("name")}
        />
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
          placeholder="Mínimo 8 caracteres"
          autoComplete="new-password"
          error={errors.password?.message}
          {...register("password")}
        />
        <PasswordInput
          label="Confirmar contraseña"
          placeholder="Repite la contraseña"
          autoComplete="new-password"
          error={errors.confirmPassword?.message}
          {...register("confirmPassword")}
        />

        {error && <Alert variant="destructive">{error.message}</Alert>}

        <Button
          type="submit"
          size="lg"
          className="mt-2"
          disabled={isPending}
          aria-busy={isPending}
          icon={<ArrowRight size={18} strokeWidth={1.8} />}
        >
          {isPending ? "Creando cuenta…" : "Crear cuenta y continuar"}
        </Button>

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
        <p className="m-0 text-center font-body text-label-md text-fg-muted">
          Al crear tu cuenta aceptas nuestros documentos legales:
        </p>
        <LegalLinks />
      </div>
    </div>
  );
}
