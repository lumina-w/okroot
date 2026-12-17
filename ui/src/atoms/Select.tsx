import {
  Children,
  forwardRef,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "#ui/lib/cn";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export type DropMenuOption = SelectOption;

interface SelectProps {
  label?: string;
  error?: string;
  options?: readonly SelectOption[];
  placeholder?: string;
  /** 46px field with a 12px label, for dense grids. */
  compact?: boolean;
  value?: string;
  defaultValue?: string;
  name?: string;
  id?: string;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  "aria-label"?: string;
  children?: ReactNode;
  onChange?: (event: ChangeEvent<HTMLSelectElement>) => void;
  onValueChange?: (value: string) => void;
}

function parseChildOptions(children: ReactNode): SelectOption[] {
  const parsed: SelectOption[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement<{ value?: string; disabled?: boolean; children?: ReactNode }>(child)) {
      return;
    }
    const rawValue = child.props.value ?? "";
    const text =
      typeof child.props.children === "string" || typeof child.props.children === "number"
        ? String(child.props.children)
        : rawValue;
    parsed.push({
      value: String(rawValue),
      label: text,
      disabled: Boolean(child.props.disabled),
    });
  });
  return parsed;
}

const VIEWPORT_MARGIN = 12;
const BOTTOM_OBSTRUCTION_GUARD = 96; // Reserve space above floating sticky bars / bottom nav when opening downward
const DESIRED_MAX_HEIGHT = 240;
const MIN_LIST_HEIGHT = 120;
const MENU_GAP = 6;

/**
 * Custom design-system dropdown list (`Select` / `DropMenu`) matching `Input`
 * tokens (`52px`/`46px`, `rounded-control` `16px`, `border-2 border-border-strong`)
 * and brand surface/active states (`bg-accent-subtle`, `text-accent`, `shadow-navigation`).
 *
 * Uses smart viewport collision detection (flipping above or below the trigger
 * and clamping `maxHeight` + horizontal bounds) and renders in a Portal so it
 * is never clipped by modals/sheets or covered by floating bottom bars.
 */
export const Select = forwardRef<HTMLButtonElement, SelectProps>(function Select(
  {
    label,
    error,
    options,
    placeholder,
    compact,
    value,
    defaultValue = "",
    name,
    id,
    disabled = false,
    className,
    "aria-label": ariaLabel,
    children,
    onChange,
    onValueChange,
  },
  ref,
) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  const labelId = `${selectId}-label`;
  const errorId = `${selectId}-error`;
  const listboxId = `${selectId}-listbox`;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const listboxRef = useRef<React.ElementRef<"ul"> | null>(null);

  const [open, setOpen] = useState(false);
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue);
  const [floatingStyle, setFloatingStyle] = useState<CSSProperties | null>(null);

  const setTriggerRefs = useCallback(
    (node: HTMLButtonElement | null) => {
      triggerRef.current = node;
      if (typeof ref === "function") {
        ref(node);
      } else if (ref) {
        ref.current = node;
      }
    },
    [ref],
  );

  const isControlled = value !== undefined;
  const currentValue = isControlled ? value : uncontrolledValue;

  const resolvedOptions = useMemo(
    () => (options ? [...options] : parseChildOptions(children)),
    [options, children],
  );

  const selectedOption = resolvedOptions.find((opt) => opt.value === currentValue);

  const [highlightedIndex, setHighlightedIndex] = useState(() => {
    const idx = resolvedOptions.findIndex((o) => o.value === currentValue);
    return idx >= 0 ? idx : 0;
  });

  const updateFloatingPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger || typeof window === "undefined") return;

    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth || 390;
    const vh = window.innerHeight || 844;

    // If inside a modal/sheet (z-50), we can use the full viewport bottom minus margin;
    // otherwise keep clearance above the sticky bottom action bar / bottom nav.
    const isInsideDialog = Boolean(trigger.closest('[role="dialog"]'));
    const bottomSafeEdge = isInsideDialog
      ? vh - VIEWPORT_MARGIN
      : vh - Math.min(BOTTOM_OBSTRUCTION_GUARD, vh * 0.16);
    const topSafeEdge = VIEWPORT_MARGIN;

    const spaceBelow = Math.max(0, bottomSafeEdge - rect.bottom - MENU_GAP);
    const spaceAbove = Math.max(0, rect.top - topSafeEdge - MENU_GAP);
    const rawSpaceBelow = Math.max(0, vh - VIEWPORT_MARGIN - rect.bottom - MENU_GAP);

    const estimatedListHeight = Math.min(
      DESIRED_MAX_HEIGHT,
      Math.max(56, resolvedOptions.length * 42 + 12),
    );

    const shouldFlipUp =
      spaceBelow < Math.min(estimatedListHeight, 170) && spaceAbove > spaceBelow;

    const availableHeight = shouldFlipUp
      ? spaceAbove
      : Math.max(spaceBelow, Math.min(rawSpaceBelow, MIN_LIST_HEIGHT));

    const maxHeight = Math.max(
      MIN_LIST_HEIGHT,
      Math.min(DESIRED_MAX_HEIGHT, Math.floor(availableHeight)),
    );

    const width = Math.min(
      Math.max(rect.width, 140),
      vw - VIEWPORT_MARGIN * 2,
    );
    const left = Math.min(
      Math.max(VIEWPORT_MARGIN, rect.left),
      Math.max(VIEWPORT_MARGIN, vw - width - VIEWPORT_MARGIN),
    );

    if (shouldFlipUp) {
      setFloatingStyle({
        position: "fixed",
        left: `${left}px`,
        width: `${width}px`,
        bottom: `${Math.max(VIEWPORT_MARGIN, vh - rect.top + MENU_GAP)}px`,
        maxHeight: `${maxHeight}px`,
      });
    } else {
      setFloatingStyle({
        position: "fixed",
        left: `${left}px`,
        width: `${width}px`,
        top: `${Math.min(vh - MIN_LIST_HEIGHT - VIEWPORT_MARGIN, rect.bottom + MENU_GAP)}px`,
        maxHeight: `${maxHeight}px`,
      });
    }
  }, [resolvedOptions.length]);

  useLayoutEffect(() => {
    if (!open) return;
    updateFloatingPosition();

    // Scroll active option into view when opening
    const activeEl = listboxRef.current?.querySelector<HTMLElement>(
      '[aria-selected="true"]',
    );
    if (activeEl && typeof activeEl.scrollIntoView === "function") {
      activeEl.scrollIntoView({ block: "nearest" });
    }
  }, [open, updateFloatingPosition]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: globalThis.PointerEvent) => {
      const target = e.target as globalThis.Node | null;
      if (
        target &&
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!listboxRef.current || !listboxRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };

    const onViewportChange = () => {
      updateFloatingPosition();
    };

    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("resize", onViewportChange);
    window.addEventListener("scroll", onViewportChange, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("resize", onViewportChange);
      window.removeEventListener("scroll", onViewportChange, true);
    };
  }, [open, updateFloatingPosition]);

  const commitValue = (nextValue: string) => {
    if (!isControlled) {
      setUncontrolledValue(nextValue);
    }
    onValueChange?.(nextValue);
    if (onChange) {
      const syntheticEvent = {
        target: { value: nextValue, name: name ?? "" },
        currentTarget: { value: nextValue, name: name ?? "" },
      } as ChangeEvent<HTMLSelectElement>;
      onChange(syntheticEvent);
    }
    setOpen(false);
  };

  const handleToggle = () => {
    if (disabled) return;
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        const idx = resolvedOptions.findIndex((o) => o.value === currentValue && !o.disabled);
        setHighlightedIndex(idx >= 0 ? idx : 0);
      }
      return next;
    });
  };

  const moveHighlight = (delta: 1 | -1) => {
    if (resolvedOptions.length === 0) return;
    let idx = highlightedIndex;
    for (let step = 0; step < resolvedOptions.length; step++) {
      idx = (idx + delta + resolvedOptions.length) % resolvedOptions.length;
      if (!resolvedOptions[idx]?.disabled) {
        setHighlightedIndex(idx);
        return;
      }
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.key === "Escape") {
      if (open) {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
      }
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
      } else {
        moveHighlight(1);
      }
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
      } else {
        moveHighlight(-1);
      }
      return;
    }
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
      } else {
        const opt = resolvedOptions[highlightedIndex];
        if (opt && !opt.disabled) {
          commitValue(opt.value);
        }
      }
    }
  };

  const describedBy = error ? errorId : undefined;

  const listboxElement = open ? (
    <ul
      ref={listboxRef}
      id={listboxId}
      role="listbox"
      aria-labelledby={label ? labelId : undefined}
      aria-label={!label ? ariaLabel : undefined}
      onPointerDown={(e) => e.stopPropagation()}
      style={floatingStyle ?? undefined}
      className={cn(
        floatingStyle
          ? "z-[70]"
          : "absolute left-0 right-0 top-[calc(100%+6px)] z-[70] max-h-60",
        "m-0 list-none overflow-y-auto overscroll-contain rounded-control border border-border bg-surface p-1.5 shadow-navigation",
      )}
    >
      {resolvedOptions.map((opt, index) => {
        const isSelected = opt.value === currentValue;
        const isHighlighted = index === highlightedIndex;
        return (
          <li key={opt.value} role="presentation">
            <button
              type="button"
              role="option"
              aria-selected={isSelected}
              disabled={opt.disabled}
              onMouseEnter={() => setHighlightedIndex(index)}
              onClick={() => {
                if (!opt.disabled) commitValue(opt.value);
              }}
              className={cn(
                "flex w-full items-center justify-between gap-2 rounded-control px-3 py-2.5 text-left font-body text-body-sm transition-colors duration-100",
                isSelected
                  ? "bg-accent-subtle font-semibold text-accent"
                  : isHighlighted
                    ? "bg-canvas text-fg"
                    : "bg-transparent text-fg hover:bg-canvas",
                opt.disabled && "cursor-not-allowed opacity-45",
              )}
            >
              <span className="whitespace-normal break-words leading-snug">
                {opt.label}
              </span>
              {isSelected && (
                <Check
                  size={16}
                  strokeWidth={2.2}
                  aria-hidden="true"
                  className="shrink-0 text-action"
                />
              )}
            </button>
          </li>
        );
      })}
    </ul>
  ) : null;

  return (
    <div ref={containerRef} className="flex w-full flex-col gap-1.5">
      {label && (
        <label
          id={labelId}
          htmlFor={selectId}
          className={cn(
            "font-body font-semibold text-fg-soft",
            compact ? "text-eyebrow tracking-normal" : "text-label-md",
          )}
        >
          {label}
        </label>
      )}

      {name && <input type="hidden" name={name} value={currentValue} />}

      <div className="relative">
        <button
          ref={setTriggerRefs}
          id={selectId}
          type="button"
          disabled={disabled}
          role="combobox"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? listboxId : undefined}
          aria-labelledby={label ? labelId : undefined}
          aria-label={!label ? ariaLabel : ariaLabel}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          onClick={handleToggle}
          onKeyDown={handleKeyDown}
          className={cn(
            compact
              ? "h-[46px] rounded-control pl-2.5 pr-9"
              : "h-[52px] rounded-control pl-4 pr-11",
            "flex w-full items-center justify-between bg-surface text-left font-body text-body-md text-fg",
            "border-2 border-border-strong outline-none",
            "transition-[border-color] duration-150",
            "focus:border-action",
            open && "border-action",
            error && "border-danger focus:border-danger",
            disabled && "cursor-not-allowed opacity-60",
            className,
          )}
        >
          <span
            className={cn(
              "truncate",
              !selectedOption && "text-fg-subtle",
            )}
          >
            {selectedOption?.label ?? placeholder ?? "Seleccionar"}
          </span>
        </button>

        <ChevronDown
          size={18}
          strokeWidth={2}
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-fg-muted transition-transform duration-150",
            open && "rotate-180 text-action",
          )}
        />

        {listboxElement &&
          (typeof document !== "undefined"
            ? createPortal(listboxElement, document.body)
            : listboxElement)}
      </div>

      {error && (
        <span
          id={errorId}
          role="alert"
          className="font-body text-label-md font-medium text-danger"
        >
          {error}
        </span>
      )}
    </div>
  );
});

/** Alias of `Select` for explicit drop-menu usage. */
export const DropMenu = Select;
