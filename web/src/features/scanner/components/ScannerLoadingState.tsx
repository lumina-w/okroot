import { useEffect, useState } from "react";

const STEPS = [
  "Leyendo la etiqueta",
  "Buscando nombres técnicos y trazas",
  "Cruzando con tu perfil",
];
const STEP_MS = 500;

/** Shown while a scan is being analyzed by the AI. */
export function ScannerLoadingState() {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const id = setInterval(
      () => setStep((s) => Math.min(s + 1, STEPS.length)),
      STEP_MS,
    );
    return () => clearInterval(id);
  }, []);

  return (
    <div
      className="flex animate-fade-in flex-col gap-5 rounded-surface border border-border bg-surface p-5"
      role="status"
      aria-live="polite"
      aria-label="Analizando producto con IA"
    >
      <div
        aria-hidden="true"
        className="relative h-[180px] overflow-hidden rounded-control border border-border"
        style={{
          background:
            "repeating-linear-gradient(0deg, var(--okroot-color-bg-canvas) 0 14px, var(--okroot-color-bg-subtle) 14px 16px)",
        }}
      >
        <div
          className="absolute left-3 right-3 h-[3px] animate-scan-line rounded-full bg-action"
          style={{ boxShadow: "0 0 18px 4px rgb(148 51 234 / 0.45)" }}
        />
        <div className="absolute bottom-3.5 right-3.5 h-7 w-7 animate-spin rounded-full border-[3px] border-accent-muted border-t-action" />
      </div>

      <div className="flex flex-col items-center gap-1 text-center">
        <p className="m-0 font-display text-[20px] font-bold tracking-[-0.02em] text-fg">
          Analizando con IA…
        </p>
        <p className="m-0 font-body text-body-sm text-fg-muted">
          Revisando ingredientes y trazas para tu perfil
        </p>
      </div>

      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {STEPS.map((label, i) => (
          <li
            key={label}
            className="flex items-center gap-2.5 rounded-control bg-canvas px-3.5 py-2.5 font-body text-body-sm font-medium text-fg transition-opacity duration-300"
            style={{ opacity: step > i ? 1 : 0.35 }}
          >
            <span
              className="h-2 w-2 rounded-full bg-action"
              aria-hidden="true"
            />
            {label}
          </li>
        ))}
      </ul>
    </div>
  );
}
