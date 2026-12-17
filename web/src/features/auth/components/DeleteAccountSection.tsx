import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Trash2 } from "lucide-react";

import { Alert, Button, PasswordInput, Sheet } from "@/shared/ui";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { isApiError } from "@/shared/api";
import type { DeletionNoticeState } from "@/features/auth/lib/accountDeletion";

interface DeleteAccountSectionProps {
  buttonClassName?: string;
}

/**
 * "Eliminar cuenta" entry in the profile. App Store and Google Play require
 * in-app account deletion for apps that let users create accounts.
 */
export function DeleteAccountSection({
  buttonClassName,
}: DeleteAccountSectionProps = {}) {
  const navigate = useNavigate();
  const { deleteAccount, deleteAccountMutation } = useAuth();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const isPending = deleteAccountMutation.isPending;

  const onOpenChange = (next: boolean) => {
    if (isPending) return;
    setOpen(next);
    if (!next) {
      setPassword("");
      setError(null);
    }
  };

  const onConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      setError("Escribe tu contraseña para confirmar.");
      return;
    }
    setError(null);
    try {
      const { deletionScheduledFor } = await deleteAccount({ password });
      const state: DeletionNoticeState = {
        deletionScheduledFor: deletionScheduledFor.toISOString(),
      };
      navigate("/login", { replace: true, state });
    } catch (err) {
      if (isApiError(err) && err.status === 403) {
        setError("La contraseña no es correcta.");
      } else {
        setError(
          isApiError(err)
            ? err.message
            : "No pudimos eliminar tu cuenta. Intenta de nuevo.",
        );
      }
    }
  };

  return (
    <>
      <Button
        variant="secondary"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className={buttonClassName}
        icon={<Trash2 size={18} strokeWidth={1.8} aria-hidden="true" />}
      >
        Eliminar cuenta
      </Button>

      <Sheet
        open={open}
        onOpenChange={onOpenChange}
        title="Eliminar cuenta"
        description="Confirma con tu contraseña para eliminar tu cuenta."
      >
        <form
          onSubmit={onConfirm}
          noValidate
          className="flex flex-col gap-3.5"
          aria-label="Confirmar eliminación de cuenta"
        >
          <ul className="m-0 flex list-disc flex-col gap-1.5 pl-5 font-body text-body-sm text-fg-muted">
            <li>
              Se borran tu perfil, diario, escaneos, recetas guardadas y lista
              de mercado.
            </li>
            <li>
              Tienes 30 días para arrepentirte: si vuelves a iniciar sesión
              antes, tu cuenta sigue como estaba.
            </li>
            <li>
              Si tienes Pro, se cancela la renovación. El periodo ya pagado no
              se reembolsa.
            </li>
          </ul>
          <PasswordInput
            label="Contraseña"
            placeholder="Tu contraseña"
            autoComplete="current-password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (error) setError(null);
            }}
          />
          {error && <Alert variant="destructive">{error}</Alert>}
          <Button
            type="submit"
            variant="destructive"
            disabled={isPending || !password.trim()}
            aria-busy={isPending}
            icon={<Trash2 size={18} strokeWidth={1.8} aria-hidden="true" />}
          >
            {isPending ? "Eliminando…" : "Eliminar mi cuenta"}
          </Button>
        </form>
      </Sheet>
    </>
  );
}
