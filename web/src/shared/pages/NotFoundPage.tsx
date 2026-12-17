import { useNavigate } from "react-router-dom";
import { Home } from "lucide-react";
import { Button } from "@/shared/ui";
import { usePageTitle } from "@/shared/lib/usePageTitle";

export default function NotFoundPage() {
  usePageTitle("No encontrado");
  const navigate = useNavigate();

  return (
    <div className="screen flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <span className="text-gradient-action font-display text-[120px] font-extrabold leading-[0.9] tracking-[-0.06em]">
        404
      </span>
      <h1 className="m-0 font-display text-[30px] font-extrabold tracking-[-0.04em] text-fg">
        Esta página no existe.
      </h1>
      <p className="m-0 font-body text-body-md text-fg-muted">
        Puede que la hayan movido.
      </p>
      <Button
        onClick={() => navigate("/")}
        fullWidth={false}
        className="px-6"
        icon={<Home size={18} strokeWidth={1.8} aria-hidden="true" />}
      >
        Volver al inicio
      </Button>
    </div>
  );
}
