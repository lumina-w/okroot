import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Wheat, Droplet, Milk, Plus, X } from "lucide-react";

import { Alert, BackButton, Button, ConfirmSheet, Input, SelectableCard, StickyBar } from "@/shared/ui";
import { useAuthStore } from "@/features/auth/stores/auth";
import { ME_QUERY_KEY } from "@/features/auth/hooks/useAuth";
import { useTriggers } from "@/features/auth/hooks/useTriggers";
import { usePageTitle } from "@/shared/lib/usePageTitle";
import { isApiError } from "@/shared/api";
import { authApi } from "@/features/auth/api/authApi";
import { FIT_GOAL_MAP, ACTIVITY_LEVEL_MAP } from "@/shared/lib/constants";
import type { Condition } from "@/shared/types";

const TOTAL_STEPS = 4;

const CONDITIONS: {
  id: Condition;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
}[] = [
  {
    id: "celiaca",
    title: "Celiaquía",
    subtitle: "Sin gluten ni trazas, en todo",
    icon: <Wheat size={22} strokeWidth={1.8} aria-hidden="true" />,
  },
  {
    id: "diabetica",
    title: "Diabetes T1 o T2",
    subtitle: "Índice glucémico y azúcares añadidos",
    icon: <Droplet size={22} strokeWidth={1.8} aria-hidden="true" />,
  },
  {
    id: "lactosa",
    title: "Intolerancia a la lactosa",
    subtitle: "Sin leche ni derivados",
    icon: <Milk size={22} strokeWidth={1.8} aria-hidden="true" />,
  },
];

const FIT_GOAL_OPTIONS: { code: string; subtitle: string }[] = [
  { code: "reduce_fat", subtitle: "Déficit calórico moderado" },
  { code: "build_muscle", subtitle: "Superávit + alto en proteína" },
  { code: "maintain", subtitle: "Macros balanceados" },
  { code: "none", subtitle: "Sin objetivo numérico: calidad sobre cantidad" },
];

const ACTIVITY_LEVEL_OPTIONS: string[] = [
  "sedentary",
  "light",
  "moderate",
  "active",
  "very_active",
];

export default function OnboardingPage() {
  usePageTitle("Configuración inicial");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const setUser = useAuthStore((s) => s.setUser);

  const [step, setStep] = useState(0);
  const [conditions, setConditions] = useState<Condition[]>(["celiaca"]);
  const [fitGoal, setFitGoal] = useState<string>("none");
  const [age, setAge] = useState("");
  const [weight, setWeight] = useState("");
  const [height, setHeight] = useState("");
  const [activityLevel, setActivityLevel] = useState<string>("sedentary");
  const [triggerInput, setTriggerInput] = useState("");
  const [pendingTriggerDelete, setPendingTriggerDelete] = useState<{
    id: number;
    name: string;
  } | null>(null);

  const handleConfirmDeleteTrigger = async () => {
    if (!pendingTriggerDelete) return;
    await removeTrigger(pendingTriggerDelete.id);
    setPendingTriggerDelete(null);
  };
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const {
    triggers,
    add: addTrigger,
    remove: removeTrigger,
    isAdding,
  } = useTriggers();

  const toggleCondition = (id: Condition) => {
    setConditions((c) =>
      c.includes(id) ? c.filter((x) => x !== id) : [...c, id],
    );
  };

  const canProceed = (): boolean => {
    if (step === 0) return conditions.length > 0;
    if (step === 1) return !!fitGoal;
    if (step === 2) return !!(age && weight && height && activityLevel);
    return true;
  };

  const handleNext = async () => {
    if (step === 2) {
      setSubmitting(true);
      setSubmitError(null);
      try {
        const updated = await authApi.onboarding({
          is_celiaca: conditions.includes("celiaca"),
          is_diabetica: conditions.includes("diabetica"),
          is_lactosa: conditions.includes("lactosa"),
          fit_goal: fitGoal,
          age: Number(age),
          weight_kg: Number(weight),
          height_cm: Number(height),
          activity_level: activityLevel,
        });
        setUser(updated);
        // useAuth copies this cache into the store on mount, so a stale entry
        // would bring back the user without the new targets.
        queryClient.setQueryData(ME_QUERY_KEY, updated);
      } catch (err) {
        setSubmitError(
          isApiError(err)
            ? err.message
            : "No se pudo guardar tu configuración. Intenta de nuevo.",
        );
        setSubmitting(false);
        return;
      }
      setSubmitting(false);
      setStep(3);
      return;
    }
    if (step < TOTAL_STEPS - 1) {
      setStep((s) => s + 1);
      return;
    }
    navigate("/scanner", { replace: true });
  };

  // Backend trigger conditions are celiac | diabetes | lactose (no "custom").
  // Tie a generic avoided ingredient to the user's first selected condition.
  const CONDITION_TO_TRIGGER: Record<
    Condition,
    "celiac" | "diabetes" | "lactose"
  > = {
    celiaca: "celiac",
    diabetica: "diabetes",
    lactosa: "lactose",
  };

  const handleAddTriggerInput = async () => {
    const name = triggerInput.trim();
    if (!name) return;
    try {
      await addTrigger({
        ingredientName: name,
        condition: CONDITION_TO_TRIGGER[conditions[0]] ?? "celiac",
      });
      setTriggerInput("");
    } catch {
      /* ignored — surfaced via hook error */
    }
  };

  const handleBack = () => {
    if (step > 0) setStep((s) => s - 1);
    else navigate(-1);
  };

  const progress = ((step + 1) / TOTAL_STEPS) * 100;
  const conditionSummary = CONDITIONS.filter((c) => conditions.includes(c.id))
    .map((c) => (c.id === "diabetica" ? "Diabetes" : c.title))
    .join(" + ");

  const H1 = "m-0 font-display text-display-sm font-extrabold text-fg";
  const LEAD = "m-0 font-body text-body-md text-fg-muted";

  return (
    <div className="screen flex min-h-dvh flex-col gap-7 px-6 pb-8">
      {/* Progress header */}
      <div className="flex flex-col gap-3.5">
        <StickyBar
          className="mx-0"
          left={
            <BackButton
              label={step === 0 ? "Volver" : "Atrás"}
              onClick={handleBack}
            />
          }
          right={
            <p
              className="m-0 font-body text-eyebrow font-semibold uppercase leading-none tracking-[0.08em] text-fg-muted"
              aria-live="polite"
              aria-atomic="true"
            >
              Paso {step + 1} de {TOTAL_STEPS}
            </p>
          }
        />
        <div
          role="progressbar"
          aria-valuenow={Math.round(progress)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Progreso: paso ${step + 1} de ${TOTAL_STEPS}`}
          className="h-1.5 overflow-hidden rounded-full bg-accent-muted"
        >
          <div
            className="h-full rounded-full bg-gradient-featured transition-[width] duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* Step 1 — Conditions */}
      {step === 0 && (
        <section
          aria-labelledby="ob-title-conditions"
          className="flex flex-col gap-5"
        >
          <div className="flex flex-col gap-2.5">
            <h1 id="ob-title-conditions" className={H1}>
              ¿Qué condiciones manejas?
            </h1>
            <p className={LEAD}>
              Marca todas las que apliquen. Cada escaneo las cruza a la vez.
            </p>
          </div>
          <div
            role="group"
            aria-label="Condiciones alimentarias"
            className="flex flex-col gap-2.5"
          >
            {CONDITIONS.map(({ id, title, subtitle, icon }) => (
              <SelectableCard
                key={id}
                selected={conditions.includes(id)}
                onClick={() => toggleCondition(id)}
                title={title}
                subtitle={subtitle}
                icon={icon}
              />
            ))}
            {conditions.length > 1 && (
              <div className="flex flex-col gap-1 rounded-control bg-gradient-featured px-[18px] py-4 text-on-action">
                <span className="font-body text-eyebrow font-semibold uppercase leading-none tracking-[0.08em] text-on-accent">
                  Perfil combinado
                </span>
                <span className="font-display text-[19px] font-bold tracking-[-0.02em]">
                  {conditionSummary} = una sola respuesta
                </span>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Step 2 — Goal */}
      {step === 1 && (
        <section
          aria-labelledby="ob-title-goal"
          className="flex flex-col gap-5"
        >
          <div className="flex flex-col gap-2.5">
            <h1 id="ob-title-goal" className={H1}>
              ¿Cuál es tu objetivo?
            </h1>
            <p className={LEAD}>Con esto ajustamos tus macros diarios.</p>
          </div>
          <div
            role="radiogroup"
            aria-label="Objetivo nutricional"
            className="flex flex-col gap-2.5"
          >
            {FIT_GOAL_OPTIONS.map(({ code, subtitle }) => (
              <SelectableCard
                key={code}
                selected={fitGoal === code}
                onClick={() => setFitGoal(code)}
                title={FIT_GOAL_MAP[code] ?? code}
                subtitle={subtitle}
                role="radio"
              />
            ))}
          </div>
        </section>
      )}

      {/* Step 3 — Physical data */}
      {step === 2 && (
        <section
          aria-labelledby="ob-title-data"
          className="flex flex-col gap-5"
        >
          <div className="flex flex-col gap-2.5">
            <h1 id="ob-title-data" className={H1}>
              Cuéntanos sobre ti
            </h1>
            <p className={LEAD}>
              Para calcular tu gasto diario. Puedes cambiarlo después.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <Input
              label="Edad"
              type="number"
              inputMode="numeric"
              min={10}
              max={120}
              value={age}
              onChange={(e) => setAge(e.target.value)}
              placeholder="29"
            />
            <Input
              label="Peso · kg"
              type="number"
              inputMode="decimal"
              min={30}
              max={300}
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              placeholder="58"
            />
            <Input
              label="Altura · cm"
              type="number"
              inputMode="numeric"
              min={100}
              max={250}
              value={height}
              onChange={(e) => setHeight(e.target.value)}
              placeholder="162"
            />
          </div>

          <fieldset className="m-0 flex flex-col gap-2 border-none p-0">
            <legend className="mb-2 font-body text-label-md font-semibold text-fg-soft">
              Nivel de actividad
            </legend>
            <div
              role="radiogroup"
              aria-label="Nivel de actividad física"
              className="flex flex-wrap gap-2"
            >
              {ACTIVITY_LEVEL_OPTIONS.map((code) => {
                const active = activityLevel === code;
                return (
                  <button
                    key={code}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setActivityLevel(code)}
                    className={`rounded-control border-2 px-4 py-2.5 font-body text-[14.5px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                      active
                        ? "border-action bg-accent-subtle text-accent"
                        : "border-border bg-surface text-fg"
                    }`}
                  >
                    {ACTIVITY_LEVEL_MAP[code] ?? code}
                  </button>
                );
              })}
            </div>
          </fieldset>
        </section>
      )}

      {/* Step 4 — Triggers (opcional) */}
      {step === 3 && (
        <section
          aria-labelledby="ob-title-triggers"
          className="flex flex-col gap-5"
        >
          <div className="flex flex-col gap-2.5">
            <h1 id="ob-title-triggers" className={H1}>
              ¿Otros ingredientes que evitas?
            </h1>
            <p className={LEAD}>Opcional. Los sumamos a cada análisis.</p>
          </div>

          <div className="flex items-end gap-2">
            <Input
              aria-label="Ingrediente"
              placeholder="Ej: maní, soya, coco"
              value={triggerInput}
              onChange={(e) => setTriggerInput(e.target.value)}
              autoComplete="off"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleAddTriggerInput();
                }
              }}
            />
            <Button
              type="button"
              onClick={() => void handleAddTriggerInput()}
              disabled={!triggerInput.trim() || isAdding}
              fullWidth={false}
              icon={<Plus size={18} strokeWidth={1.8} aria-hidden="true" />}
            >
              Agregar
            </Button>
          </div>

          {triggers.length > 0 && (
            <ul
              className="m-0 flex list-none flex-wrap gap-2 p-0"
              aria-label="Ingredientes agregados"
            >
              {triggers.map((t) => (
                <li
                  key={t.id}
                  className="inline-flex h-[38px] items-center gap-1.5 rounded-full bg-accent-subtle pl-3.5 pr-2 font-body text-body-sm font-semibold text-accent"
                >
                  {t.ingredientName}
                  <button
                    type="button"
                    onClick={() =>
                      setPendingTriggerDelete({
                        id: t.id,
                        name: t.ingredientName,
                      })
                    }
                    aria-label={`Eliminar ${t.ingredientName}`}
                    className="grid h-[26px] w-[26px] place-items-center rounded-full bg-surface text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  >
                    <X size={14} strokeWidth={2} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <div className="min-h-4 flex-1" aria-hidden="true" />

      {submitError && <Alert variant="destructive">{submitError}</Alert>}

      <Button
        size="lg"
        onClick={handleNext}
        disabled={!canProceed() || submitting}
        aria-busy={submitting}
        icon={<ArrowRight size={18} strokeWidth={1.8} aria-hidden="true" />}
        aria-label={
          step === TOTAL_STEPS - 1
            ? "Empezar a usar OKroot"
            : "Continuar al paso siguiente"
        }
      >
        {submitting
          ? "Guardando…"
          : step === TOTAL_STEPS - 1
            ? "Empezar a usar OKroot"
            : "Continuar"}
      </Button>

      <ConfirmSheet
        open={pendingTriggerDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingTriggerDelete(null);
        }}
        title="¿Eliminar ingrediente?"
        description={`Se eliminará "${pendingTriggerDelete?.name ?? ""}" de tu lista. Esta acción no se puede revertir.`}
        destructive
        onConfirm={handleConfirmDeleteTrigger}
      />
    </div>
  );
}
