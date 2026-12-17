import { useNavigate } from "react-router-dom";

import { useAuthStore } from "@/features/auth/stores/auth";
import { BrandMark } from "@/shared/ui";

function initialsOf(name: string | undefined): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((p) => p[0]?.toUpperCase() ?? "").join("") || "?";
}

export function AppHeader() {
  const user = useAuthStore((s) => s.user);
  const navigate = useNavigate();
  const initials = initialsOf(user?.name);

  return (
    <header
      className="sticky top-3 z-20 mx-3 mt-3 flex items-center justify-between rounded-control border border-border bg-accent-subtle/90 px-4 py-2.5 shadow-navigation backdrop-blur-[12px]"
      aria-label="Barra superior"
    >
      <BrandMark size={22} />
      <button
        type="button"
        onClick={() => navigate("/profile")}
        aria-label={`Abrir perfil de ${user?.name ?? "usuario"}`}
        title={user?.name ?? "Perfil"}
        className="w-11 h-11 overflow-hidden rounded-full grid place-items-center bg-surface border border-border text-accent font-display font-bold text-[15px] transition-colors duration-150 hover:border-action focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
      >
        {user?.avatarUrl ? (
          <img
            src={user.avatarUrl}
            alt={user.name || "Foto de perfil"}
            className="h-full w-full object-cover"
          />
        ) : (
          initials
        )}
      </button>
    </header>
  );
}
