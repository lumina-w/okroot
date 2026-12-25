import { useEffect, useState } from "react";
import { Check } from "lucide-react";

import { Alert, Button, Card, Input, Spinner } from "@/shared/ui";
import { useHealthLog } from "@/features/diary/hooks/useHealthLog";
import { formatApiError } from "@/shared/api";
import type {
  DailyHealthLog,
  EnergyLevel,
  SaveHealthLogPayload,
  SkinStatus,
} from "@/features/diary/types/diary";

const ENERGY_LEVELS: EnergyLevel[] = [1, 2, 3, 4, 5];
const SKIN_OPTIONS: { value: SkinStatus; label: string }[] = [
  { value: "clear", label: "Limpia" },
  { value: "mild", label: "Leve" },
  { value: "moderate", label: "Moderada" },
  { value: "severe", label: "Severa" },
];

/** Largest value the backend column holds (5 digits, 1 decimal). */
const GLUCOSE_MAX = 9999.9;
const GLUCOSE_PATTERN = /^\d+(\.\d)?$/;
const GLUCOSE_ERROR = "Ingresa un valor válido, con máximo un decimal.";

const CHIP =
  "rounded-full font-body font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus";
const CHIP_ON = "border-action bg-action text-on-action";
const CHIP_OFF = "border-border bg-surface text-fg";
const LEGEND = "mb-2 font-body text-label-md font-semibold text-fg-soft";
const HINT = "m-0 font-body text-label-md text-fg-muted";

interface HealthValues {
  skin: SkinStatus | null;
  energy: EnergyLevel | null;
  glucose: string;
  notes: string;
}

function toValues(log: DailyHealthLog | null): HealthValues {
  return {
    skin: log?.skinStatus ?? null,
    energy: log?.energyLevel ?? null,
    glucose: log?.glucoseMgDl != null ? String(log.glucoseMgDl) : "",
    notes: log?.notes ?? "",
  };
}

/** Only what changed: the backend keeps every field that is not sent. */
function changedFields(
  saved: HealthValues,
  values: HealthValues,
): SaveHealthLogPayload {
  const out: SaveHealthLogPayload = {};
  if (values.skin !== saved.skin) out.skinStatus = values.skin;
  if (values.energy !== saved.energy) out.energyLevel = values.energy;
  if (values.glucose !== saved.glucose)
    out.glucoseMgDl = values.glucose === "" ? null : Number(values.glucose);
  if (values.notes !== saved.notes) out.notes = values.notes;
  return out;
}

function hasRecord(log: DailyHealthLog): boolean {
  return (
    log.skinStatus != null ||
    log.energyLevel != null ||
    log.glucoseMgDl != null ||
    !!log.notes
  );
}

interface HealthLogFieldsProps {
  log: DailyHealthLog | null;
  isSaving: boolean;
  onSave: (changes: SaveHealthLogPayload) => Promise<DailyHealthLog>;
}

function HealthLogFields({ log, isSaving, onSave }: HealthLogFieldsProps) {
  const [saved, setSaved] = useState(() => toValues(log));
  const [values, setValues] = useState(saved);
  const [shownLog, setShownLog] = useState(log);
  const [glucoseUnreadable, setGlucoseUnreadable] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  // A sync can replace the log, e.g. when the server rejects a queued save. Take
  // its values, except in the fields being edited.
  if (log !== shownLog) {
    const next = toValues(log);
    setShownLog(log);
    setSaved(next);
    setValues((v) => ({
      skin: v.skin === saved.skin ? next.skin : v.skin,
      energy: v.energy === saved.energy ? next.energy : v.energy,
      glucose: v.glucose === saved.glucose ? next.glucose : v.glucose,
      notes: v.notes === saved.notes ? next.notes : v.notes,
    }));
  }

  useEffect(() => {
    if (!justSaved) return;
    const timer = setTimeout(() => setJustSaved(false), 2000);
    return () => clearTimeout(timer);
  }, [justSaved]);

  const update = (patch: Partial<HealthValues>) =>
    setValues((v) => ({ ...v, ...patch }));

  const changes = changedFields(saved, values);
  const hasChanges = Object.keys(changes).length > 0;
  const glucoseInvalid =
    glucoseUnreadable ||
    (values.glucose !== "" &&
      (!GLUCOSE_PATTERN.test(values.glucose) ||
        Number(values.glucose) > GLUCOSE_MAX));

  const handleSave = async () => {
    try {
      setSaved(toValues(await onSave(changes)));
      setJustSaved(true);
    } catch {
      /* surfaced by the parent through the mutation error */
    }
  };

  return (
    <>
      <fieldset className="m-0 flex flex-col gap-2 border-none p-0">
        <legend className={LEGEND}>Energía</legend>
        <div
          role="radiogroup"
          className="grid grid-cols-5 gap-1.5"
          aria-label="Nivel de energía"
        >
          {ENERGY_LEVELS.map((n) => {
            const active = values.energy === n;
            return (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => update({ energy: active ? null : n })}
                className={`h-11 border text-body-md ${CHIP} ${active ? CHIP_ON : CHIP_OFF}`}
              >
                {n}
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="m-0 flex flex-col gap-2 border-none p-0">
        <legend className={LEGEND}>Piel</legend>
        <div
          role="radiogroup"
          className="grid grid-cols-2 gap-1.5"
          aria-label="Estado de la piel"
        >
          {SKIN_OPTIONS.map(({ value, label }) => {
            const active = values.skin === value;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => update({ skin: active ? null : value })}
                className={`h-11 border px-2 text-body-sm ${CHIP} ${active ? CHIP_ON : CHIP_OFF}`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </fieldset>
      <p className={HINT}>Toca de nuevo una opción para quitarla.</p>

      <Input
        label="Glucosa · mg/dl"
        type="number"
        inputMode="decimal"
        min={0}
        max={GLUCOSE_MAX}
        step="0.1"
        value={values.glucose}
        onChange={(e) => {
          // A number input reports "" for text it cannot parse, which would
          // otherwise be saved as a cleared value.
          setGlucoseUnreadable(e.target.validity.badInput);
          update({ glucose: e.target.value });
        }}
        placeholder="95"
        error={glucoseInvalid ? GLUCOSE_ERROR : undefined}
      />
      <Input
        label="Notas"
        type="text"
        value={values.notes}
        onChange={(e) => update({ notes: e.target.value })}
        placeholder="Opcional"
      />

      <Button
        onClick={() => void handleSave()}
        disabled={isSaving || glucoseInvalid || !hasChanges}
        aria-busy={isSaving}
        icon={<Check size={18} strokeWidth={1.8} aria-hidden="true" />}
      >
        {isSaving
          ? "Guardando…"
          : justSaved
            ? "Guardado ✓"
            : "Guardar registro"}
      </Button>
    </>
  );
}

/**
 * Daily health log. The fields mount only once that day's log has loaded and
 * remount on every date change, so blanks or another day's values can never
 * overwrite what is stored.
 */
export function HealthLogForm({ date }: { date: string }) {
  const { log, logQuery, saveMutation, save, isSaving, week, avgGlucose } =
    useHealthLog(date);
  const daysWithRecord = week.filter(hasRecord).length;

  // The mutation outlives a date change; its error belongs to the day it saved.
  const saveError =
    saveMutation.variables?.date === date ? saveMutation.error : null;

  return (
    <Card aria-labelledby="health-title" className="flex flex-col gap-3.5">
      <h2
        id="health-title"
        className="m-0 font-display text-[20px] font-extrabold tracking-[-0.03em] text-fg"
      >
        ¿Cómo te sentiste?
      </h2>

      {saveError && (
        <Alert variant="destructive">
          {formatApiError(saveError, "No se pudo guardar el registro.")}
        </Alert>
      )}

      {log !== undefined ? (
        <HealthLogFields
          key={date}
          log={log}
          isSaving={isSaving}
          onSave={(changes) => save({ ...changes, date })}
        />
      ) : logQuery.isError ? (
        <>
          <Alert variant="destructive">
            {formatApiError(logQuery.error, "No se pudo cargar el registro.")}
          </Alert>
          <Button variant="secondary" onClick={() => void logQuery.refetch()}>
            Reintentar
          </Button>
        </>
      ) : logQuery.fetchStatus === "paused" ? (
        <Alert variant="info">
          Sin conexión. Tu registro se cargará cuando vuelva la red.
        </Alert>
      ) : (
        <div className="flex justify-center py-6">
          <Spinner size={24} />
        </div>
      )}

      {avgGlucose != null && (
        <p className={HINT}>
          Glucosa promedio de la semana: <strong>{avgGlucose}</strong> mg/dl
        </p>
      )}
      {daysWithRecord > 0 && (
        <p className={HINT}>
          {daysWithRecord} día{daysWithRecord === 1 ? "" : "s"} con registro de
          salud esta semana
        </p>
      )}
    </Card>
  );
}
