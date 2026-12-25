import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Check, Plus, ScanLine } from "lucide-react";

import {
  Sheet,
  Button,
  ConfirmSheet,
  Input,
  Segmented,
  Alert,
} from "@/shared/ui";
import { scanConfirmation, scanToMeal } from "@/shared/hooks/scanMeal";
import { useRecentScans } from "@/shared/hooks/useRecentScans";
import { useDiary } from "@/features/diary/hooks/useDiary";
import { mealTypeFromSlot } from "@/features/diary/mappers/diaryMapper";
import { isApiError } from "@/shared/api";
import type {
  MealEntry,
  UpdateMealEntryPayload,
} from "@/features/diary/types/diary";
import type { Macros, MealSlot, ScanResult } from "@/shared/types";

interface AddFoodSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mealSlot: MealSlot;
  mealLabel: string;
  date?: string;
  /** Edits this meal instead of adding a new one. */
  entry?: MealEntry;
}

const NUMBER_ERROR = "Valor inválido";

/**
 * Form values stay as text so an empty field is not read as zero. The limits
 * are the API's: whole kcal and one decimal for macros.
 */
const numberText = (pattern: RegExp, max: number) =>
  z
    .string()
    .trim()
    .refine((v) => v === "" || (pattern.test(v) && Number(v) <= max), {
      message: NUMBER_ERROR,
    });
const macroText = numberText(/^\d+([.,]\d)?$/, 999);

const manualSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Ingresa el nombre del alimento")
    .max(255, "El nombre es muy largo"),
  kcal: numberText(/^\d+$/, 9999),
  protein: macroText,
  carbs: macroText,
  fat: macroText,
});

type ManualFormData = z.infer<typeof manualSchema>;

const EMPTY_FORM: ManualFormData = {
  name: "",
  kcal: "0",
  protein: "0",
  carbs: "0",
  fat: "0",
};

const numberAsText = (v: number | string | null | undefined): string =>
  v == null ? "" : String(Number(v));

function entryToForm(entry: MealEntry): ManualFormData {
  return {
    name: entry.foodName,
    kcal: numberAsText(entry.estimatedCalories),
    protein: numberAsText(entry.proteinG),
    carbs: numberAsText(entry.carbsG),
    fat: numberAsText(entry.fatG),
  };
}

type Tab = "historial" | "manual";
type LoggableScan = ScanResult & { name: string; macros: Macros };

const isLoggable = (scan: ScanResult): scan is LoggableScan =>
  !!scan.name && !!scan.macros;

const decimal = (v: string): string | null =>
  v === "" ? null : v.replace(",", ".");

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
  entry,
}: AddFoodSheetProps) {
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>(entry ? "manual" : "historial");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [pendingScan, setPendingScan] = useState<LoggableScan | null>(null);

  const history = useRecentScans();
  const { addMeal, updateMeal, isAddingMeal, isUpdatingMeal } = useDiary(date);
  const isSaving = isAddingMeal || isUpdatingMeal;

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, dirtyFields },
  } = useForm<ManualFormData>({
    resolver: zodResolver(manualSchema),
    defaultValues: entry ? entryToForm(entry) : EMPTY_FORM,
  });

  const save = async (action: () => Promise<unknown>) => {
    setSubmitError(null);
    try {
      await action();
      reset();
      onOpenChange(false);
    } catch (err) {
      setSubmitError(isApiError(err) ? err.message : "Error al guardar.");
    }
  };

  const addScan = (scan: LoggableScan) =>
    save(() =>
      addMeal({
        ...scanToMeal(scan.name, scan.macros),
        mealType: mealTypeFromSlot(mealSlot),
      }),
    );

  const handleAddFromHistory = (scan: LoggableScan) => {
    if (scanConfirmation(scan.verdict)) setPendingScan(scan);
    else void addScan(scan);
  };

  const onManualSubmit = (data: ManualFormData) => {
    if (!entry) {
      void save(() =>
        addMeal({
          mealType: mealTypeFromSlot(mealSlot),
          foodName: data.name,
          estimatedCalories: Number(data.kcal),
          proteinG: decimal(data.protein) ?? "0",
          carbsG: decimal(data.carbs) ?? "0",
          fatG: decimal(data.fat) ?? "0",
        }),
      );
      return;
    }
    const changes: UpdateMealEntryPayload = {
      ...(dirtyFields.name ? { foodName: data.name } : {}),
      ...(dirtyFields.kcal
        ? { estimatedCalories: data.kcal === "" ? null : Number(data.kcal) }
        : {}),
      ...(dirtyFields.protein ? { proteinG: decimal(data.protein) } : {}),
      ...(dirtyFields.carbs ? { carbsG: decimal(data.carbs) } : {}),
      ...(dirtyFields.fat ? { fatG: decimal(data.fat) } : {}),
    };
    if (Object.keys(changes).length === 0) {
      onOpenChange(false);
      return;
    }
    void save(() => updateMeal(entry.id, changes));
  };

  const handleFormSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    // A number input reports "" for text it cannot parse, which would
    // otherwise be saved as an empty value.
    const unreadable = Array.from(
      e.currentTarget.querySelectorAll("input"),
    ).some((input) => input.validity.badInput);
    if (unreadable) {
      e.preventDefault();
      setSubmitError("Revisa los números ingresados.");
      return;
    }
    void handleSubmit(onManualSubmit)(e);
  };

  const scans = history.filter(isLoggable);
  const confirmation = pendingScan && scanConfirmation(pendingScan.verdict);

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={entry ? "Editar comida" : `Agregar a ${mealLabel}`}
    >
      {!entry && (
        <Segmented
          options={TAB_OPTIONS}
          value={tab}
          onChange={setTab}
          aria-label="Tipo de ingreso"
          idPrefix="tab"
        />
      )}

      <div
        id="tab-panel-historial"
        role="tabpanel"
        aria-labelledby="tab-historial"
        hidden={tab !== "historial"}
        className="flex max-h-[55vh] flex-col gap-3 overflow-y-auto"
      >
        {scans.length === 0 ? (
          <p className="m-0 py-10 text-center font-body text-body-sm text-fg-muted">
            Todavía no escaneas nada con macros nutricionales.{" "}
            <span className="font-semibold text-action">
              Usa el escáner primero →
            </span>
          </p>
        ) : (
          <>
            <span className="font-body text-eyebrow font-semibold uppercase leading-none tracking-[0.08em] text-fg-muted">
              Escaneos recientes
            </span>
            <ul className="m-0 list-none overflow-hidden rounded-surface border border-border bg-surface p-0">
              {scans.map((item, i, arr) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      disabled={isSaving}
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
                          {item.macros.kcal} kcal · P {item.macros.protein} g
                          · C {item.macros.carbs} g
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
        role={entry ? undefined : "tabpanel"}
        aria-labelledby={entry ? undefined : "tab-manual"}
        hidden={tab !== "manual"}
        className="max-h-[55vh] overflow-y-auto"
      >
        <form
          onSubmit={handleFormSubmit}
          noValidate
          className="flex flex-col gap-2.5"
          aria-label={entry ? "Editar comida" : "Ingreso manual de alimento"}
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
          <Button
            type="submit"
            disabled={isSaving}
            aria-busy={isSaving}
            icon={
              entry ? (
                <Check size={18} strokeWidth={1.8} aria-hidden="true" />
              ) : (
                <Plus size={18} strokeWidth={1.8} aria-hidden="true" />
              )
            }
          >
            {isSaving
              ? "Guardando…"
              : entry
                ? "Guardar cambios"
                : `Agregar a ${mealLabel}`}
          </Button>
        </form>
      </div>

      {submitError && <Alert variant="destructive">{submitError}</Alert>}

      {!entry && (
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
      )}

      {pendingScan && confirmation && (
        <ConfirmSheet
          open
          onOpenChange={(next) => {
            if (!next) setPendingScan(null);
          }}
          title={confirmation.title}
          description={confirmation.description}
          confirmLabel="Sí, registrar"
          onConfirm={() => {
            setPendingScan(null);
            void addScan(pendingScan);
          }}
        />
      )}
    </Sheet>
  );
}
