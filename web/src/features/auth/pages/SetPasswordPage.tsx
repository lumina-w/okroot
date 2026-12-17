import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useLocation, useNavigate, type Location } from "react-router-dom";
import { ArrowRight, LogOut } from "lucide-react";

import { Alert, BrandMark, Button, PasswordInput } from "@/shared/ui";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { usePageTitle } from "@/shared/lib/usePageTitle";
import { isApiError } from "@/shared/api";
import { SET_PASSWORD_PATH } from "@/shared/components/ProtectedRoute";

const schema = z
  .object({
    password: z.string().min(8, "Mínimo 8 caracteres"),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Las contraseñas no coinciden",
    path: ["confirmPassword"],
  });

type FormData = z.infer<typeof schema>;

/**
 * Mandatory step for accounts created with Google or Apple: they have no
 * password, and the app needs one to confirm sensitive actions such as
 * deleting the account. ProtectedRoute sends every such user here.
 */
export default function SetPasswordPage() {
  usePageTitle("Crea tu contraseña");
  const navigate = useNavigate();
  const location = useLocation();
  const { user, setPassword, setPasswordMutation, logout } = useAuth();

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  const from = (location.state as { from?: Location } | null)?.from;

  const onSubmit = async ({ password }: FormData) => {
    try {
      const updated = await setPassword({ password });
      const fallback =
        updated.onboardingComplete === false ? "/onboarding" : "/scanner";
      const target =
        from && from.pathname !== SET_PASSWORD_PATH ? from.pathname : fallback;
      navigate(target, { replace: true });
    } catch (err) {
      if (isApiError(err) && err.fields?.password) {
        setError("password", {
          type: "server",
          message: err.fields.password[0],
        });
      } else if (isApiError(err) && err.status === 409) {
        navigate("/scanner", { replace: true });
      }
    }
  };

  const onSignOut = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const isPending = setPasswordMutation.isPending;
  const error =
    setPasswordMutation.error && !setPasswordMutation.error.fields
      ? setPasswordMutation.error
      : null;

  return (
    <div className="screen flex min-h-dvh flex-col gap-8 px-6 pb-9 pt-24">
      <BrandMark size={32} />

      <div className="flex flex-col gap-3">
        <h1 className="m-0 font-display text-display-lg font-extrabold text-fg">
          Crea tu contraseña.
        </h1>
        <p className="m-0 font-body text-body-lg text-fg-muted">
          Entraste con Google o Apple. Para proteger tu cuenta, crea una
          contraseña: te la pediremos para confirmar cambios importantes.
        </p>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="flex flex-col gap-3.5"
        aria-label="Formulario para crear contraseña"
      >
        {user?.email && (
          <input
            type="email"
            name="username"
            autoComplete="username"
            value={user.email}
            readOnly
            hidden
          />
        )}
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
          {isPending ? "Guardando…" : "Guardar y continuar"}
        </Button>
        <Button
          type="button"
          variant="secondary"
          onClick={onSignOut}
          icon={<LogOut size={18} strokeWidth={1.8} aria-hidden="true" />}
        >
          Cerrar sesión
        </Button>
      </form>
    </div>
  );
}
