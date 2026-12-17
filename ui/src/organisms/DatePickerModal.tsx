import { useEffect, useId, useMemo, useState } from "react";
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  X,
} from "lucide-react";
import { cn } from "#ui/lib/cn";
import { todayIsoDate } from "#ui/lib/date";
import { Button } from "#ui/atoms/Button";
import { Select } from "#ui/atoms/Select";
import { Sheet } from "#ui/organisms/Sheet";

const MONTH_OPTIONS = [
  { value: "0", label: "Enero" },
  { value: "1", label: "Febrero" },
  { value: "2", label: "Marzo" },
  { value: "3", label: "Abril" },
  { value: "4", label: "Mayo" },
  { value: "5", label: "Junio" },
  { value: "6", label: "Julio" },
  { value: "7", label: "Agosto" },
  { value: "8", label: "Septiembre" },
  { value: "9", label: "Octubre" },
  { value: "10", label: "Noviembre" },
  { value: "11", label: "Diciembre" },
] as const;

const WEEKDAYS = ["L", "M", "M", "J", "V", "S", "D"] as const;

function parseIsoDate(iso?: string): { year: number; month: number; day: number } | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return null;
  const dt = new Date(y, m - 1, d);
  if (
    dt.getFullYear() !== y ||
    dt.getMonth() !== m - 1 ||
    dt.getDate() !== d
  ) {
    return null;
  }
  return { year: y, month: m - 1, day: d };
}

function toIsoString(year: number, month0: number, day: number): string {
  const y = String(year).padStart(4, "0");
  const m = String(month0 + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatDisplayDate(iso?: string): string {
  const parsed = parseIsoDate(iso);
  if (!parsed) return "";
  const dt = new Date(parsed.year, parsed.month, parsed.day);
  return new Intl.DateTimeFormat("es-CO", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(dt);
}

export interface DatePickerModalProps {
  id?: string;
  label?: string;
  /** Render label and trigger inline in a single horizontal row (e.g., "Otra fecha"). */
  inlineLabel?: boolean;
  /** Current ISO date value (`YYYY-MM-DD`) or `""` when empty. */
  value: string;
  /** Called with the selected ISO date (`YYYY-MM-DD`) or `""` when cleared. */
  onChange: (nextIso: string) => void;
  placeholder?: string;
  min?: string;
  max?: string;
  error?: string;
  /** 46px trigger height (matches `Input compact`). */
  compact?: boolean;
  /** Allow clearing the selected date inside the modal. */
  allowClear?: boolean;
  disabled?: boolean;
  modalTitle?: string;
  modalDescription?: string;
  "aria-label"?: string;
  className?: string;
}

/**
 * Reusable date selector trigger + modal (`Sheet`) styled with OKroot design system v2 tokens.
 * Replaces native `<input type="date">` across the application.
 */
export function DatePickerModal({
  id,
  label,
  inlineLabel = false,
  value,
  onChange,
  placeholder = "Seleccionar fecha",
  min = "1900-01-01",
  max,
  error,
  compact = false,
  allowClear = false,
  disabled = false,
  modalTitle,
  modalDescription,
  "aria-label": ariaLabel,
  className,
}: DatePickerModalProps) {
  const generatedId = useId();
  const triggerId = id ?? generatedId;
  const errorId = `${triggerId}-error`;
  const labelId = `${triggerId}-label`;
  const valueId = `${triggerId}-value`;
  const hiddenNameId = `${triggerId}-name`;
  // WCAG 2.5.3: the accessible name must contain the visible text, so it is
  // the label (visible, or aria-label rendered for screen readers only)
  // followed by the date or placeholder the button shows.
  const hiddenName = ariaLabel;
  const nameIds = [
    ariaLabel ? hiddenNameId : label ? labelId : undefined,
    valueId,
  ]
    .filter(Boolean)
    .join(" ");

  const todayIso = useMemo(() => todayIsoDate(), []);
  const todayParsed = useMemo(
    () => parseIsoDate(todayIso) ?? { year: 2026, month: 0, day: 1 },
    [todayIso],
  );

  const [open, setOpen] = useState(false);
  const [draftDate, setDraftDate] = useState<string>(value);
  const [viewYear, setViewYear] = useState<number>(todayParsed.year);
  const [viewMonth, setViewMonth] = useState<number>(todayParsed.month);

  useEffect(() => {
    if (!open) return;
    setDraftDate(value);
    const initial =
      parseIsoDate(value) ??
      parseIsoDate(max && max < todayIso ? max : todayIso) ??
      todayParsed;
    setViewYear(initial.year);
    setViewMonth(initial.month);
  }, [open, value, max, todayIso, todayParsed]);

  const minYear = useMemo(() => {
    const p = parseIsoDate(min);
    return p ? p.year : 1900;
  }, [min]);

  const maxYear = useMemo(() => {
    const p = parseIsoDate(max);
    return p ? p.year : todayParsed.year + 10;
  }, [max, todayParsed.year]);

  const yearOptions = useMemo(() => {
    const list: { value: string; label: string }[] = [];
    const start = Math.min(minYear, maxYear);
    const end = Math.max(minYear, maxYear);
    for (let y = end; y >= start; y -= 1) {
      list.push({ value: String(y), label: String(y) });
    }
    return list;
  }, [minYear, maxYear]);

  const calendarCells = useMemo(() => {
    const firstDayOfWeek = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: ( { day: number; iso: string; disabled: boolean } | null )[] = [];

    for (let i = 0; i < firstDayOfWeek; i += 1) {
      cells.push(null);
    }

    for (let d = 1; d <= daysInMonth; d += 1) {
      const iso = toIsoString(viewYear, viewMonth, d);
      const isBeforeMin = Boolean(min && iso < min);
      const isAfterMax = Boolean(max && iso > max);
      cells.push({
        day: d,
        iso,
        disabled: isBeforeMin || isAfterMax,
      });
    }

    return cells;
  }, [viewYear, viewMonth, min, max]);

  const canGoPrevMonth = useMemo(() => {
    const prevYear = viewMonth === 0 ? viewYear - 1 : viewYear;
    const prevMonth = viewMonth === 0 ? 11 : viewMonth - 1;
    const lastDayPrev = toIsoString(
      prevYear,
      prevMonth,
      new Date(prevYear, prevMonth + 1, 0).getDate(),
    );
    return !min || lastDayPrev >= min;
  }, [viewYear, viewMonth, min]);

  const canGoNextMonth = useMemo(() => {
    const nextYear = viewMonth === 11 ? viewYear + 1 : viewYear;
    const nextMonth = viewMonth === 11 ? 0 : viewMonth + 1;
    const firstDayNext = toIsoString(nextYear, nextMonth, 1);
    return !max || firstDayNext <= max;
  }, [viewYear, viewMonth, max]);

  const handlePrevMonth = () => {
    if (!canGoPrevMonth) return;
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (!canGoNextMonth) return;
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const isTodayAllowed =
    (!min || todayIso >= min) && (!max || todayIso <= max);

  const handleSelectToday = () => {
    if (!isTodayAllowed) return;
    setDraftDate(todayIso);
    setViewYear(todayParsed.year);
    setViewMonth(todayParsed.month);
  };

  const handleConfirm = () => {
    onChange(draftDate);
    setOpen(false);
  };

  const handleClear = () => {
    setDraftDate("");
    onChange("");
    setOpen(false);
  };

  const displayText = formatDisplayDate(value);

  return (
    <div
      className={cn(
        inlineLabel
          ? "flex w-full items-center gap-2.5"
          : "flex w-full flex-col gap-1.5",
        className,
      )}
    >
      {label && (
        <label
          id={labelId}
          htmlFor={triggerId}
          className={cn(
            "font-body font-semibold text-fg-soft",
            inlineLabel && "shrink-0",
            compact && !inlineLabel ? "text-eyebrow tracking-normal" : "text-label-md",
          )}
        >
          {label}
        </label>
      )}

      <div className={cn("relative", inlineLabel ? "min-w-0 flex-1" : "w-full")}>
        <button
          id={triggerId}
          type="button"
          disabled={disabled}
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-labelledby={nameIds}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={cn(
            compact
              ? "h-[46px] px-3.5 rounded-control"
              : "h-[52px] px-4 rounded-control",
            "flex w-full items-center justify-between gap-2 bg-surface text-left",
            "font-body text-body-md",
            displayText ? "text-fg font-medium" : "text-fg-subtle",
            "border-2 border-border-strong outline-none",
            "transition-[border-color,background-color] duration-150",
            "hover:border-action focus-visible:border-action focus-visible:ring-2 focus-visible:ring-focus/20",
            "disabled:cursor-not-allowed disabled:opacity-40",
            error && "border-danger focus-visible:border-danger",
          )}
        >
          {hiddenName && (
            <span id={hiddenNameId} className="sr-only">
              {hiddenName}
            </span>
          )}
          <span id={valueId} className="truncate">
            {displayText || placeholder}
          </span>
          <span
            aria-hidden="true"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-sm bg-accent-subtle text-action"
          >
            <Calendar size={17} strokeWidth={1.9} />
          </span>
        </button>
      </div>

      {error && (
        <p
          id={errorId}
          role="alert"
          aria-live="polite"
          className="m-0 font-body text-label-md font-medium text-danger"
        >
          {error}
        </p>
      )}

      <Sheet
        open={open}
        onOpenChange={setOpen}
        title={modalTitle ?? label ?? "Seleccionar fecha"}
        description={modalDescription}
      >
        <div className="flex flex-col gap-3.5">
          {/* Month / Year selectors + step buttons */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrevMonth}
              disabled={!canGoPrevMonth}
              aria-label="Mes anterior"
              className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-control border border-border bg-surface text-fg transition-colors duration-150 hover:border-action hover:bg-accent-subtle hover:text-action disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <ChevronLeft size={18} strokeWidth={2} aria-hidden="true" />
            </button>

            <div className="grid min-w-0 flex-1 grid-cols-[1.35fr_1fr] gap-2">
              <Select
                compact
                aria-label="Mes"
                value={String(viewMonth)}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                options={MONTH_OPTIONS}
              />
              <Select
                compact
                aria-label="Año"
                value={String(viewYear)}
                onChange={(e) => setViewYear(Number(e.target.value))}
                options={yearOptions}
              />
            </div>

            <button
              type="button"
              onClick={handleNextMonth}
              disabled={!canGoNextMonth}
              aria-label="Mes siguiente"
              className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-control border border-border bg-surface text-fg transition-colors duration-150 hover:border-action hover:bg-accent-subtle hover:text-action disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              <ChevronRight size={18} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          {/* Calendar card */}
          <div className="rounded-control border border-border bg-surface p-3">
            <div
              className="mb-1.5 grid grid-cols-7 gap-1 text-center"
              aria-hidden="true"
            >
              {WEEKDAYS.map((wd, idx) => (
                <span
                  key={`${wd}-${idx}`}
                  className="py-1 font-body text-eyebrow font-semibold uppercase tracking-[0.06em] text-fg-muted"
                >
                  {wd}
                </span>
              ))}
            </div>

            <div
              role="group"
              aria-label={`${MONTH_OPTIONS[viewMonth]?.label ?? ""} ${viewYear}`}
              className="grid grid-cols-7 gap-1"
            >
              {calendarCells.map((cell, idx) => {
                if (!cell) {
                  return <div key={`empty-${idx}`} className="h-10" aria-hidden="true" />;
                }

                const isSelected = cell.iso === draftDate;
                const isToday = cell.iso === todayIso;

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    disabled={cell.disabled}
                    onClick={() => setDraftDate(cell.iso)}
                    aria-label={`${cell.day} de ${MONTH_OPTIONS[viewMonth]?.label ?? ""} de ${viewYear}`}
                    aria-pressed={isSelected}
                    aria-current={isToday ? "date" : undefined}
                    className={cn(
                      "grid h-10 w-full place-items-center rounded-control font-display text-[15px] font-bold transition-colors duration-150",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus",
                      "disabled:cursor-not-allowed disabled:opacity-30",
                      isSelected
                        ? "bg-action text-on-action shadow-action"
                        : isToday
                          ? "border-2 border-action bg-accent-subtle text-accent"
                          : "bg-transparent text-fg hover:bg-accent-subtle hover:text-accent",
                    )}
                  >
                    {cell.day}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected preview & quick actions */}
          <div className="flex items-center justify-between gap-2 rounded-control bg-accent-subtle px-3.5 py-2.5">
            <div className="flex min-w-0 flex-col">
              <span className="font-body text-eyebrow font-semibold uppercase tracking-[0.06em] text-accent-emphasis">
                Fecha seleccionada
              </span>
              <span className="truncate font-display text-[16px] font-bold text-fg">
                {draftDate ? formatDisplayDate(draftDate) : "Sin seleccionar"}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {isTodayAllowed && (
                <button
                  type="button"
                  onClick={handleSelectToday}
                  className="rounded-control border border-border-accent bg-surface px-3 py-1.5 font-body text-label-md font-semibold text-action transition-colors duration-150 hover:bg-accent-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  Hoy
                </button>
              )}
              {allowClear && draftDate && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="inline-flex items-center gap-1 rounded-control border border-border bg-surface px-2.5 py-1.5 font-body text-label-md font-semibold text-fg-muted transition-colors duration-150 hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                >
                  <RotateCcw size={13} strokeWidth={2} aria-hidden="true" />
                  Limpiar
                </button>
              )}
            </div>
          </div>

          {/* Modal actions */}
          <div className="flex flex-row gap-2.5 pt-1">
            <Button
              type="button"
              variant="secondary"
              fullWidth
              onClick={() => setOpen(false)}
              icon={<X size={18} strokeWidth={1.8} aria-hidden="true" />}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="primary"
              fullWidth
              disabled={!draftDate}
              onClick={handleConfirm}
              icon={<Check size={18} strokeWidth={1.8} aria-hidden="true" />}
            >
              Aplicar fecha
            </Button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
