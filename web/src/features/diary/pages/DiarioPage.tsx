import { useEffect, useMemo, useState } from "react";
import { Check } from "lucide-react";

import { MainLayout } from "@/shared/layout/MainLayout";
import {
  Header,
  Card,
  MealAccordion,
  Button,
  ConfirmSheet,
  DatePickerModal,
  Spinner,
  Input,
  Alert,
} from "@/shared/ui";
import { AddFoodSheet } from "@/features/diary/components/AddFoodSheet";
import { useDiary, useDiaryWeek } from "@/features/diary/hooks/useDiary";
import { useHealthLog } from "@/features/diary/hooks/useHealthLog";
import {
  mealSlotFromType,
  todayIsoDate,
} from "@/features/diary/mappers/diaryMapper";
import { formatApiError } from "@/shared/api";
import { usePageTitle } from "@/shared/lib/usePageTitle";
import type {
  MealEntry,
  SkinStatus,
  EnergyLevel,
} from "@/features/diary/types/diary";
import type { DiaryEntry, MealSlot } from "@/shared/types";

const WEEK_DAYS = ["L", "M", "M", "J", "V", "S", "D"];

const KCAL_GOAL_TOTAL = 1800;
const PROTEIN_GOAL = 95;
const CARBS_GOAL = 220;
const FAT_GOAL = 60;

const MEALS: {
  slot: MealSlot;
  emoji: string;
  label: string;
  kcalGoal: number;
}[] = [
  {
    slot: "desayuno",
    emoji: "☀️",
    label: "Desayuno",
    kcalGoal: Math.round(KCAL_GOAL_TOTAL * 0.28),
  },
  {
    slot: "almuerzo",
    emoji: "🌤️",
    label: "Almuerzo",
    kcalGoal: Math.round(KCAL_GOAL_TOTAL * 0.36),
  },
  {
    slot: "cena",
    emoji: "🌙",
    label: "Cena",
    kcalGoal: Math.round(KCAL_GOAL_TOTAL * 0.28),
  },
  {
    slot: "snack",
    emoji: "🍎",
    label: "Snack",
    kcalGoal: Math.round(KCAL_GOAL_TOTAL * 0.11),
  },
];

function toDiaryEntry(m: MealEntry): DiaryEntry & { backendId: number } {
  return {
    id: String(m.id),
    backendId: m.id,
    mealSlot: mealSlotFromType(m.mealType),
    name: m.foodName,
    macros: {
      kcal: m.estimatedCalories ?? 0,
      protein: m.proteinG ? Math.round(parseFloat(m.proteinG)) : 0,
      carbs: m.carbsG ? Math.round(parseFloat(m.carbsG)) : 0,
      fat: m.fatG ? Math.round(parseFloat(m.fatG)) : 0,
    },
    loggedAt: m.date,
  };
}

export default function DiarioPage() {
  usePageTitle("Mi diario");

  const [selectedDate, setSelectedDate] = useState<string>(todayIsoDate());

  const {
    entries,
    totals,
    isLoading: isDayLoading,
    error: diaryError,
    deleteMeal,
    isDeletingMeal,
  } = useDiary(selectedDate);

  const weekQuery = useDiaryWeek();

  const {
    log: healthLog,
    save: saveHealth,
    isSaving: isSavingHealth,
    week: healthWeek,
    avgGlucose,
    error: healthError,
  } = useHealthLog(selectedDate);

  const [sheetSlot, setSheetSlot] = useState<MealSlot | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{
    id: number;
    name: string;
  } | null>(null);
  const [skin, setSkin] = useState<SkinStatus | "">("");
  const [glucose, setGlucose] = useState("");
  const [energy, setEnergy] = useState<EnergyLevel | 0>(0);
  const [notes, setNotes] = useState("");
  const [healthSaved, setHealthSaved] = useState(false);

  useEffect(() => {
    if (!healthSaved) return;
    const timer = setTimeout(() => setHealthSaved(false), 2000);
    return () => clearTimeout(timer);
  }, [healthSaved]);

  const totalsNum = useMemo(
    () => ({
      kcal: totals.calories,
      protein: Math.round(parseFloat(totals.protein || "0")),
      carbs: Math.round(parseFloat(totals.carbs || "0")),
      fat: Math.round(parseFloat(totals.fat || "0")),
    }),
    [totals],
  );

  const kcalPct = Math.min((totalsNum.kcal / KCAL_GOAL_TOTAL) * 100, 100);

  const entriesBySlot = useMemo(() => {
    const map: Record<MealSlot, (DiaryEntry & { backendId: number })[]> = {
      desayuno: [],
      almuerzo: [],
      cena: [],
      snack: [],
    };
    for (const e of entries) {
      const ui = toDiaryEntry(e);
      map[ui.mealSlot].push(ui);
    }
    return map;
  }, [entries]);

  const handleAdd = (slot: MealSlot) => {
    setSheetSlot(slot);
    setSheetOpen(true);
  };

  const handleRemove = (uiId: string) => {
    const num = Number(uiId);
    if (!Number.isFinite(num)) return;
    const match = entries.find((e) => e.id === num);
    setPendingDelete({ id: num, name: match?.foodName ?? "esta comida" });
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    try {
      await deleteMeal(pendingDelete.id);
      setPendingDelete(null);
    } catch {
      /* surfaced via diaryError */
    }
  };

  const handleSaveHealth = async () => {
    try {
      await saveHealth({
        ...(skin ? { skinStatus: skin } : {}),
        ...(glucose ? { glucoseMgDl: Number(glucose) } : {}),
        ...(energy ? { energyLevel: energy } : {}),
        ...(notes ? { notes } : {}),
      });
      setHealthSaved(true);
    } catch {
      /* surfaced via healthError */
    }
  };

  const errorMsg = diaryError
    ? formatApiError(diaryError, "No se pudo cargar tu diario.")
    : null;
  const healthErrMsg = healthError
    ? formatApiError(healthError, "No se pudo guardar el registro.")
    : null;

  const macroBars = [
    { label: "Prot", val: totalsNum.protein, goal: PROTEIN_GOAL, unit: "g" },
    { label: "Carbs", val: totalsNum.carbs, goal: CARBS_GOAL, unit: "g" },
    { label: "Grasa", val: totalsNum.fat, goal: FAT_GOAL, unit: "g" },
  ];

  const CHIP =
    "rounded-full font-body font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus";

  return (
    <MainLayout>
      <Header
        eyebrow={new Intl.DateTimeFormat("es-CO", {
          weekday: "long",
          day: "numeric",
          month: "long",
        }).format(new Date(`${selectedDate}T00:00:00`))}
        title="Mi diario"
      />

      <div className="flex flex-col gap-[18px] px-5 pt-[18px]">
        {/* Week strip */}
        {weekQuery.isLoading ? (
          <div className="flex justify-center py-3">
            <Spinner size={20} />
          </div>
        ) : (
          <ol
            className="m-0 grid list-none grid-cols-7 gap-1 p-0"
            aria-label="Días de la semana"
          >
            {(weekQuery.data?.days ?? []).slice(0, 7).map((day) => {
              const date = new Date(`${day.date}T00:00:00`);
              const dayLabel = WEEK_DAYS[(date.getDay() + 6) % 7];
              const dayNum = date.getDate();
              const isSelected = day.date === selectedDate;
              return (
                <li key={day.date}>
                  <button
                    type="button"
                    onClick={() => setSelectedDate(day.date)}
                    className={`flex h-[60px] w-full flex-col items-center justify-center gap-0.5 rounded-control border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                      isSelected
                        ? "border-action bg-action text-on-action"
                        : "border-border bg-surface text-fg"
                    }`}
                    aria-label={`${dayLabel} ${dayNum}, ${day.entriesCount} comidas`}
                    aria-current={isSelected ? "date" : undefined}
                  >
                    <span
                      className="font-body text-label-sm font-semibold opacity-75"
                      aria-hidden="true"
                    >
                      {dayLabel}
                    </span>
                    <span className="font-display text-[17px] font-bold">
                      {dayNum}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        )}

        {/* Any-date picker (keeps access to days outside the strip) */}
        <DatePickerModal
          id="diary-date"
          label="Otra fecha"
          inlineLabel
          compact
          modalTitle="Seleccionar fecha del diario"
          modalDescription="Elige cualquier día para consultar o registrar tus comidas y síntomas."
          value={selectedDate}
          max={todayIsoDate()}
          onChange={(nextDate) => setSelectedDate(nextDate || todayIsoDate())}
          aria-label="Seleccionar fecha del diario"
        />

        {errorMsg && <Alert variant="destructive">{errorMsg}</Alert>}

        {/* Calorie overview */}
        <div className="flex flex-col gap-4 rounded-surface bg-gradient-featured p-[22px] text-on-action">
          {isDayLoading ? (
            <div className="flex justify-center py-6">
              <Spinner size={28} />
            </div>
          ) : (
            <>
              <div className="flex items-end justify-between">
                <div className="flex flex-col gap-1">
                  <span className="font-body text-eyebrow font-semibold uppercase leading-none tracking-[0.08em] text-on-accent">
                    Consumidas
                  </span>
                  <span className="whitespace-nowrap font-display text-[44px] font-extrabold leading-[0.95] tracking-[-0.045em]">
                    {totalsNum.kcal}
                    <span className="text-[16px] font-medium tracking-normal text-on-accent">
                      {" "}
                      / {KCAL_GOAL_TOTAL} kcal
                    </span>
                  </span>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className="font-body text-eyebrow font-semibold uppercase leading-none tracking-[0.08em] text-on-accent">
                    Restan
                  </span>
                  <span className="font-display text-[24px] font-bold">
                    {Math.max(0, KCAL_GOAL_TOTAL - totalsNum.kcal)}
                  </span>
                </div>
              </div>

              <div
                role="progressbar"
                aria-valuenow={Math.round(kcalPct)}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`${totalsNum.kcal} de ${KCAL_GOAL_TOTAL} kcal consumidas`}
                className="h-2 overflow-hidden rounded-full bg-on-action/20"
              >
                <div
                  className="h-full rounded-full bg-surface transition-[width] duration-300"
                  style={{ width: `${kcalPct}%` }}
                />
              </div>

              <div
                className="grid grid-cols-3 gap-2.5"
                aria-label="Macros del día"
              >
                {macroBars.map(({ label, val, goal, unit }) => (
                  <div key={label} className="flex flex-col gap-1.5">
                    <div className="flex items-baseline justify-between">
                      <span className="font-body text-eyebrow font-normal normal-case tracking-normal text-on-accent">
                        {label}
                      </span>
                      <span className="font-display text-[15px] font-bold">
                        {val}
                        <span className="font-body text-label-sm font-medium text-on-accent">
                          /{goal}
                        </span>
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-valuenow={Math.round(
                        Math.min((val / goal) * 100, 100),
                      )}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`${label}: ${val} de ${goal} ${unit}`}
                      className="h-1 overflow-hidden rounded-full bg-on-action/20"
                    >
                      <div
                        className="h-full rounded-full bg-on-accent"
                        style={{
                          width: `${Math.min((val / goal) * 100, 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Meal accordions */}
        <section aria-label="Comidas del día" className="flex flex-col gap-2.5">
          {MEALS.map(({ slot, emoji, label, kcalGoal }) => (
            <MealAccordion
              key={slot}
              emoji={emoji}
              title={label}
              kcalGoal={kcalGoal}
              items={entriesBySlot[slot]}
              onAdd={() => handleAdd(slot)}
              onRemove={handleRemove}
            />
          ))}
        </section>

        {/* Health log */}
        <Card aria-labelledby="health-title" className="flex flex-col gap-3.5">
          <h2
            id="health-title"
            className="m-0 font-display text-[20px] font-extrabold tracking-[-0.03em] text-fg"
          >
            ¿Cómo te sentiste hoy?
          </h2>

          {healthErrMsg && <Alert variant="destructive">{healthErrMsg}</Alert>}

          <fieldset className="m-0 flex flex-col gap-2 border-none p-0">
            <legend className="mb-2 font-body text-label-md font-semibold text-fg-soft">
              Energía
            </legend>
            <div
              role="radiogroup"
              className="grid grid-cols-5 gap-1.5"
              aria-label="Nivel de energía"
            >
              {[1, 2, 3, 4, 5].map((n) => {
                const active = energy === n;
                return (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setEnergy(n as EnergyLevel)}
                    className={`h-11 border text-body-md ${CHIP} ${
                      active
                        ? "border-action bg-action text-on-action"
                        : "border-border bg-surface text-fg"
                    }`}
                  >
                    {n}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset className="m-0 flex flex-col gap-2 border-none p-0">
            <legend className="mb-2 font-body text-label-md font-semibold text-fg-soft">
              Piel
            </legend>
            <div
              role="radiogroup"
              className="grid grid-cols-2 gap-1.5"
              aria-label="Estado de la piel"
            >
              {(["clear", "mild", "moderate", "severe"] as SkinStatus[]).map(
                (sk) => {
                  const active = skin === sk;
                  const skinLabel = {
                    clear: "Limpia",
                    mild: "Leve",
                    moderate: "Moderada",
                    severe: "Severa",
                  }[sk];
                  return (
                    <button
                      key={sk}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setSkin(sk)}
                      className={`h-11 border px-2 text-body-sm ${CHIP} ${
                        active
                          ? "border-action bg-action text-on-action"
                          : "border-border bg-surface text-fg"
                      }`}
                    >
                      {skinLabel}
                    </button>
                  );
                },
              )}
            </div>
          </fieldset>

          <Input
            label="Glucosa · mg/dl"
            type="number"
            inputMode="numeric"
            value={glucose}
            onChange={(e) => setGlucose(e.target.value)}
            placeholder="95"
            aria-describedby="glucose-help"
          />
          <Input
            label="Notas"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Opcional"
          />

          {healthLog && (
            <p
              className="m-0 font-body text-label-md text-fg-muted"
              id="glucose-help"
            >
              Último registro: energía {healthLog.energyLevel ?? "—"}, glucosa{" "}
              {healthLog.glucoseMgDl ?? "—"} mg/dl
            </p>
          )}
          {avgGlucose != null && (
            <p className="m-0 font-body text-label-md text-fg-muted">
              Glucosa promedio de la semana: <strong>{avgGlucose}</strong> mg/dl
            </p>
          )}
          {healthWeek.length > 0 && (
            <p className="m-0 font-body text-label-md text-fg-muted">
              {healthWeek.length} día{healthWeek.length === 1 ? "" : "s"} con
              registro de salud esta semana
            </p>
          )}

          <Button
            onClick={handleSaveHealth}
            disabled={isSavingHealth}
            aria-busy={isSavingHealth}
            icon={<Check size={18} strokeWidth={1.8} aria-hidden="true" />}
          >
            {isSavingHealth
              ? "Guardando…"
              : healthSaved
                ? "Guardado ✓"
                : "Guardar registro"}
          </Button>
        </Card>
      </div>

      {sheetSlot && (
        <AddFoodSheet
          open={sheetOpen}
          onOpenChange={(open) => {
            setSheetOpen(open);
            if (!open) setSheetSlot(null);
          }}
          mealSlot={sheetSlot}
          mealLabel={
            MEALS.find((m) => m.slot === sheetSlot)?.label ?? sheetSlot
          }
          date={selectedDate}
        />
      )}

      <ConfirmSheet
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
        title="¿Eliminar comida?"
        description={`Se eliminará "${pendingDelete?.name ?? ""}" de tu diario. Esta acción no se puede revertir.`}
        confirmLabel={isDeletingMeal ? "Eliminando…" : "Eliminar"}
        destructive
        isPending={isDeletingMeal}
        onConfirm={handleConfirmDelete}
      />
    </MainLayout>
  );
}
