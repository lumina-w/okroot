import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Lock } from "lucide-react";
import { Alert, Button, PasswordInput } from "@/shared/ui";
import { isApiError } from "@/shared/api";
import { authApi } from "@/features/auth/api/authApi";
import { useAuth } from "@/features/auth/hooks/useAuth";

/**
 * Security card inside Datos personales: allows changing the current password
 * or creating a first password when the account came from Google/Apple.
 */
export function ChangePasswordCard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const resetForm = () => {
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(false);

    if (!currentPassword) {
      setError("Ingresa tu contraseña actual.");
      return;
    }
    if (newPassword.length < 8) {
      setError("La nueva contraseña debe tener al menos 8 caracteres.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Las contraseñas nuevas no coinciden.");
      return;
    }

    setSubmitting(true);
    try {
      await authApi.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      resetForm();
      setExpanded(false);
      setSuccess(true);
    } catch (err) {
      setError(
        isApiError(err)
          ? err.message
          : "No se pudo actualizar la contraseña.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      aria-labelledby="profile-password"
      className="flex flex-col gap-3 rounded-surface border border-border bg-surface p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2
            id="profile-password"
            className="m-0 font-display text-heading-md font-bold text-fg"
          >
            Contraseña
          </h2>
          <p className="m-0 mt-0.5 font-body text-body-sm text-fg-muted">
            {user?.hasPassword === false
              ? "Aún no tienes contraseña local configurada."
              : "Actualiza tu contraseña cuando lo necesites."}
          </p>
        </div>
        {!expanded && (
          <Button
            type="button"
            variant="secondary"
            size="md"
            fullWidth={false}
            icon={<Lock size={15} strokeWidth={1.8} aria-hidden="true" />}
            onClick={() => {
              if (user?.hasPassword === false) {
                navigate("/set-password");
                return;
              }
              setSuccess(false);
              setExpanded(true);
            }}
          >
            {user?.hasPassword === false ? "Crear" : "Cambiar"}
          </Button>
        )}
      </div>

      {success && (
        <Alert
          variant="success"
          placement="floating"
          autoHideMs={3000}
          onDismiss={() => setSuccess(false)}
        >
          Contraseña actualizada
        </Alert>
      )}

      {expanded && (
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          {error && <Alert variant="destructive">{error}</Alert>}
          <PasswordInput
            label="Contraseña actual"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            autoComplete="current-password"
            placeholder="••••••••"
          />
          <PasswordInput
            label="Nueva contraseña"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            autoComplete="new-password"
            placeholder="Mínimo 8 caracteres"
          />
          <PasswordInput
            label="Confirmar nueva contraseña"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            autoComplete="new-password"
            placeholder="Repite la nueva contraseña"
          />
          <div className="flex items-center gap-2 pt-1">
            <Button
              type="button"
              variant="secondary"
              className="flex-1"
              onClick={() => {
                resetForm();
                setExpanded(false);
              }}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              className="flex-1"
              disabled={submitting}
              aria-busy={submitting}
            >
              {submitting ? "Actualizando…" : "Actualizar"}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
