import { useMemo, useState } from "react";

import { MainLayout } from "@/shared/layout/MainLayout";
import {
  Header,
  MealAccordion,
  ConfirmSheet,
  DatePickerModal,
  Spinner,
  Alert,
} from "@/shared/ui";
import { useAuthStore } from "@/features/auth/stores/auth";
import { AddFoodSheet } from "@/features/diary/components/AddFoodSheet";
import { HealthLogForm } from "@/features/diary/components/HealthLogForm";
import { useDiary, useDiaryWeek } from "@/features/diary/hooks/useDiary";
import {
  goalPct,
  splitDailyCalories,
  usableGoal,
} from "@/features/diary/lib/nutritionGoals";
import {
  mealSlotFromType,
  todayIsoDate,
} from "@/features/diary/mappers/diaryMapper";
import { formatApiError } from "@/shared/api";
import { usePageTitle } from "@/shared/lib/usePageTitle";
import type { MealEntry } from "@/features/diary/types/diary";
import type { DiaryEntry, MealSlot } from "@/shared/types";

const WEEK_DAYS = ["L", "M", "M", "J", "V", "S", "D"];

const MEALS: { slot: MealSlot; emoji: string; label: string }[] = [
  { slot: "desayuno", emoji: "☀️", label: "Desayuno" },
  { slot: "almuerzo", emoji: "🌤️", label: "Almuerzo" },
  { slot: "cena", emoji: "🌙", label: "Cena" },
  { slot: "snack", emoji: "🍎", label: "Snack" },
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
  const user = useAuthStore((s) => s.user);
  const kcalGoal = usableGoal(user?.dailyCalorieTarget);
  const mealGoals = splitDailyCalories(kcalGoal);

  const [selectedDate, setSelectedDate] = useState<string>(todayIsoDate());

  const {
    dayLog,
    entries,
    totals,
    isLoading: isDayLoading,
    error: diaryError,
    deleteMeal,
    isDeletingMeal,
  } = useDiary(selectedDate);

  const weekQuery = useDiaryWeek();

  const [sheetSlot, setSheetSlot] = useState<MealSlot | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<MealEntry | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{
    id: number;
    name: string;
  } | null>(null);
  const totalsNum = useMemo(
    () => ({
      kcal: totals.calories,
      protein: Math.round(parseFloat(totals.protein || "0")),
      carbs: Math.round(parseFloat(totals.carbs || "0")),
      fat: Math.round(parseFloat(totals.fat || "0")),
    }),
    [totals],
  );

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
    setEditing(null);
    setSheetSlot(slot);
    setSheetOpen(true);
  };

  const handleEdit = (uiId: string) => {
    const entry = entries.find((e) => String(e.id) === uiId);
    if (!entry) return;
    setEditing(entry);
    setSheetSlot(mealSlotFromType(entry.mealType));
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

  const errorMsg = diaryError
    ? formatApiError(diaryError, "No se pudo cargar tu diario.")
    : null;

  const isDayUnknown =
    !isDayLoading && !diaryError && (!dayLog || dayLog.incomplete === true);

  const macroBars = [
    {
      label: "Prot",
      val: totalsNum.protein,
      goal: usableGoal(user?.macroTargets?.proteinG),
    },
    {
      label: "Carbs",
      val: totalsNum.carbs,
      goal: usableGoal(user?.macroTargets?.carbsG),
    },
    {
      label: "Grasa",
      val: totalsNum.fat,
      goal: usableGoal(user?.macroTargets?.fatG),
    },
  ];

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
        {isDayUnknown && (
          <Alert variant="info">
            Sin conexión. Este día no está guardado en tu dispositivo, así que
            pueden faltar comidas.
          </Alert>
        )}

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
                      {kcalGoal != null && `/ ${kcalGoal} `}kcal
                    </span>
                  </span>
                </div>
                {kcalGoal != null && (
                  <div className="flex flex-col items-end gap-1">
                    <span className="font-body text-eyebrow font-semibold uppercase leading-none tracking-[0.08em] text-on-accent">
                      Restan
                    </span>
                    <span className="font-display text-[24px] font-bold">
                      {Math.max(0, kcalGoal - totalsNum.kcal)}
                    </span>
                  </div>
                )}
              </div>

              {kcalGoal != null && (
                <div
                  role="progressbar"
                  aria-valuenow={Math.round(goalPct(totalsNum.kcal, kcalGoal))}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`${totalsNum.kcal} de ${kcalGoal} kcal consumidas`}
                  className="h-2 overflow-hidden rounded-full bg-on-action/20"
                >
                  <div
                    className="h-full rounded-full bg-surface transition-[width] duration-300"
                    style={{ width: `${goalPct(totalsNum.kcal, kcalGoal)}%` }}
                  />
                </div>
              )}

              <div
                className="grid grid-cols-3 gap-2.5"
                aria-label="Macros del día"
              >
                {macroBars.map(({ label, val, goal }) => (
                  <div key={label} className="flex flex-col gap-1.5">
                    <div className="flex items-baseline justify-between">
                      <span className="font-body text-eyebrow font-normal normal-case tracking-normal text-on-accent">
                        {label}
                      </span>
                      <span className="font-display text-[15px] font-bold">
                        {val}
                        <span className="font-body text-label-sm font-medium text-on-accent">
                          {goal != null ? `/${goal}` : " g"}
                        </span>
                      </span>
                    </div>
                    {goal != null && (
                      <div
                        role="progressbar"
                        aria-valuenow={Math.round(goalPct(val, goal))}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={`${label}: ${val} de ${goal} g`}
                        className="h-1 overflow-hidden rounded-full bg-on-action/20"
                      >
                        <div
                          className="h-full rounded-full bg-on-accent"
                          style={{ width: `${goalPct(val, goal)}%` }}
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Meal accordions */}
        <section aria-label="Comidas del día" className="flex flex-col gap-2.5">
          {MEALS.map(({ slot, emoji, label }) => (
            <MealAccordion
              key={slot}
              emoji={emoji}
              title={label}
              kcalGoal={mealGoals?.[slot] ?? null}
              items={entriesBySlot[slot]}
              onAdd={() => handleAdd(slot)}
              onEdit={handleEdit}
              onRemove={handleRemove}
            />
          ))}
        </section>

        <HealthLogForm date={selectedDate} />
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
          entry={editing ?? undefined}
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
