import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Plus, ScanLine } from "lucide-react";

import { Sheet, Button, Input, Segmented, Alert } from "@/shared/ui";
import { useRecentScans } from "@/shared/hooks/useRecentScans";
import { useDiary } from "@/features/diary/hooks/useDiary";
import { mealTypeFromSlot } from "@/features/diary/mappers/diaryMapper";
import { isApiError } from "@/shared/api";
import type { MealSlot } from "@/shared/types";

interface AddFoodSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mealSlot: MealSlot;
  mealLabel: string;
  date?: string;
}

const manualSchema = z.object({
  name: z.string().min(2, "Ingresa el nombre del alimento"),
  kcal: z.coerce.number().min(0).max(9999),
  protein: z.coerce.number().min(0).max(999),
  carbs: z.coerce.number().min(0).max(999),
  fat: z.coerce.number().min(0).max(999),
});

type ManualFormData = z.infer<typeof manualSchema>;
type Tab = "historial" | "manual";

const TAB_OPTIONS = [
  { value: "historial", label: "Del historial" },
  { value: "manual", label: "Ingreso manual" },
] as const;

export function AddFoodSheet({
  open,
  onOpenChange,
  mealSlot,
  mealLabel,
  date,
}: AddFoodSheetProps) {
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>("historial");
  const [submitError, setSubmitError] = useState<string | null>(null);

  const history = useRecentScans();
  const { addMeal, isAddingMeal } = useDiary(date);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ManualFormData>({
    resolver: zodResolver(manualSchema),
    defaultValues: { name: "", kcal: 0, protein: 0, carbs: 0, fat: 0 },
  });

  const submit = async (payload: ManualFormData) => {
    setSubmitError(null);
    try {
      await addMeal({
        mealType: mealTypeFromSlot(mealSlot),
        foodName: payload.name,
        estimatedCalories: payload.kcal,
        proteinG: String(payload.protein),
        carbsG: String(payload.carbs),
        fatG: String(payload.fat),
      });
      reset();
      onOpenChange(false);
    } catch (err) {
      if (isApiError(err)) setSubmitError(err.message);
      else setSubmitError("Error al guardar.");
    }
  };

  const handleAddFromHistory = (scan: (typeof history)[0]) => {
    if (!scan.name || !scan.macros) return;
    void submit({
      name: scan.name,
      kcal: scan.macros.kcal,
      protein: scan.macros.protein,
      carbs: scan.macros.carbs,
      fat: scan.macros.fat,
    });
  };

  const onManualSubmit = (data: ManualFormData) => void submit(data);

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={`Agregar a ${mealLabel}`}
    >
      <Segmented
        options={TAB_OPTIONS}
        value={tab}
        onChange={setTab}
        aria-label="Tipo de ingreso"
        idPrefix="tab"
      />

      <div
        id="tab-panel-historial"
        role="tabpanel"
        aria-labelledby="tab-historial"
        hidden={tab !== "historial"}
        className="flex max-h-[55vh] flex-col gap-3 overflow-y-auto"
      >
        {history.length === 0 ? (
          <p className="m-0 py-10 text-center font-body text-body-sm text-fg-muted">
            Todavía no escaneas nada con macros nutricionales.{" "}
            <span className="font-semibold text-action">
              Usa el escáner primero →
            </span>
          </p>
        ) : (
          <>
            <span className="font-body text-eyebrow font-semibold uppercase leading-none tracking-[0.08em] text-fg-muted">
              Aptos para ti · recientes
            </span>
            <ul className="m-0 list-none overflow-hidden rounded-surface border border-border bg-surface p-0">
              {history
                .filter((s) => s.name && s.macros)
                .map((item, i, arr) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      disabled={isAddingMeal}
                      onClick={() => handleAddFromHistory(item)}
                      className={`flex w-full items-center gap-3 bg-surface px-4 py-3.5 text-left transition-colors duration-150 hover:bg-accent-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus disabled:opacity-50 ${
                        i < arr.length - 1 ? "border-b border-subtle" : ""
                      }`}
                    >
                      <span className="flex min-w-0 flex-1 flex-col gap-px">
                        <span className="truncate font-body text-body-md font-semibold text-fg">
                          {item.name}
                        </span>
                        <span className="font-body text-[12.5px] text-fg-muted">
                          {item.macros?.kcal} kcal · P {item.macros?.protein} g
                          · C {item.macros?.carbs} g
                        </span>
                      </span>
                      <span
                        aria-label="Agregar"
                        className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-full bg-action text-on-action"
                      >
                        <Plus size={16} strokeWidth={2.2} aria-hidden="true" />
                      </span>
                    </button>
                  </li>
                ))}
            </ul>
          </>
        )}
      </div>

      <div
        id="tab-panel-manual"
        role="tabpanel"
        aria-labelledby="tab-manual"
        hidden={tab !== "manual"}
        className="max-h-[55vh] overflow-y-auto"
      >
        <form
          onSubmit={handleSubmit(onManualSubmit)}
          noValidate
          className="flex flex-col gap-2.5"
          aria-label="Ingreso manual de alimento"
        >
          <Input
            aria-label="Nombre del alimento"
            placeholder="Ej: manzana verde mediana"
            autoComplete="off"
            error={errors.name?.message}
            {...register("name")}
          />
          <div className="grid grid-cols-4 gap-1.5">
            <Input
              compact
              label="Kcal"
              type="number"
              inputMode="numeric"
              placeholder="0"
              error={errors.kcal?.message}
              {...register("kcal")}
            />
            <Input
              compact
              label="Prot"
              type="number"
              inputMode="decimal"
              placeholder="0"
              error={errors.protein?.message}
              {...register("protein")}
            />
            <Input
              compact
              label="Carbs"
              type="number"
              inputMode="decimal"
              placeholder="0"
              error={errors.carbs?.message}
              {...register("carbs")}
            />
            <Input
              compact
              label="Grasa"
              type="number"
              inputMode="decimal"
              placeholder="0"
              error={errors.fat?.message}
              {...register("fat")}
            />
          </div>
          {submitError && <Alert variant="destructive">{submitError}</Alert>}
          <Button
            type="submit"
            disabled={isAddingMeal}
            aria-busy={isAddingMeal}
            icon={<Plus size={18} strokeWidth={1.8} aria-hidden="true" />}
          >
            {isAddingMeal ? "Guardando…" : `Agregar a ${mealLabel}`}
          </Button>
        </form>
      </div>

      <Button
        variant="secondary"
        icon={<ScanLine size={18} strokeWidth={1.8} aria-hidden="true" />}
        onClick={() => {
          onOpenChange(false);
          navigate("/scanner");
        }}
      >
        Escanear un producto nuevo
      </Button>
    </Sheet>
  );
}
