import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Camera, Crown, LogOut, Plus, Save, Trash2, X } from "lucide-react";

import {
  Alert,
  BackButton,
  Button,
  Checkbox,
  ConfirmSheet,
  DatePickerModal,
  Input,
  Select,
  StickyBar,
} from "@/shared/ui";
import { ME_QUERY_KEY, useAuth } from "@/features/auth/hooks/useAuth";
import { useTriggers } from "@/features/auth/hooks/useTriggers";
import { AppInstallSection } from "@/features/auth/components/AppInstallSection";
import { ChangePasswordCard } from "@/features/auth/components/ChangePasswordCard";
import { EmailConfirmationNotice } from "@/features/auth/components/EmailConfirmationNotice";
import { DeleteAccountSection } from "@/features/auth/components/DeleteAccountSection";
import { useAuthStore } from "@/features/auth/stores/auth";
import { usePageTitle } from "@/shared/lib/usePageTitle";
import { isApiError } from "@/shared/api";
import { authApi } from "@/features/auth/api/authApi";
import { conditionsFromUser } from "@/features/auth/mappers/userMapper";
import { FIT_GOAL_MAP, ACTIVITY_LEVEL_MAP } from "@/shared/lib/constants";
import type { TriggerCondition, User } from "@/features/auth/types/auth";
import type { Condition } from "@/shared/types";

const CONDITIONS: { id: Condition; label: string }[] = [
  { id: "celiaca", label: "Celiaquía" },
  { id: "diabetica", label: "Diabetes" },
  { id: "lactosa", label: "Intolerancia a la lactosa" },
];

// Backend codes (labels from constants — single source of truth).
const FIT_GOAL_OPTIONS: { code: string; subtitle: string }[] = [
  { code: "reduce_fat", subtitle: "Déficit calórico moderado" },
  { code: "build_muscle", subtitle: "Superávit + alto en proteína" },
  { code: "maintain", subtitle: "Macros balanceados" },
  { code: "none", subtitle: "Sin objetivo numérico" },
];

const ACTIVITY_OPTIONS = [
  "sedentary",
  "light",
  "moderate",
  "active",
  "very_active",
] as const;

const FIT_GOAL_SELECT_OPTIONS = FIT_GOAL_OPTIONS.map(({ code, subtitle }) => ({
  value: code,
  label: `${FIT_GOAL_MAP[code] ?? code} · ${subtitle}`,
}));

const ACTIVITY_SELECT_OPTIONS = ACTIVITY_OPTIONS.map((code) => ({
  value: code,
  label: ACTIVITY_LEVEL_MAP[code] ?? code,
}));

const TRIGGER_CONDITION_OPTIONS = [
  { value: "celiac", label: "Celiaquía" },
  { value: "lactose", label: "Intolerancia a la lactosa" },
  { value: "diabetes", label: "Diabetes" },
] as const;

function calculateAgeFromBirthDate(birthDateStr: string): number | null {
  if (!birthDateStr) return null;
  const parts = birthDateStr.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  const [y, m, d] = parts;
  const today = new Date();
  let years = today.getFullYear() - y;
  if (
    today.getMonth() + 1 < m ||
    (today.getMonth() + 1 === m && today.getDate() < d)
  ) {
    years -= 1;
  }
  return years >= 0 && years <= 120 ? years : null;
}

const ALLOWED_AVATAR_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);
const MAX_AVATAR_BYTES = 5 * 1024 * 1024; // 5 MB

async function readAvatarFile(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("No se pudo leer la imagen."));
    reader.readAsDataURL(file);
  });

  if (typeof document === "undefined") return dataUrl;

  return new Promise<string>((resolve) => {
    const img = document.createElement("img");
    img.onload = () => {
      const maxDim = 512;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

const SAVED_MESSAGE = "Cambios guardados";

function sameConditions(a: Condition[], b: Condition[]): boolean {
  return a.length === b.length && a.every((x) => b.includes(x));
}

type WeightUnit = "kg" | "lb";
type HeightUnit = "cm" | "m";
const LB_PER_KG = 2.20462;
const round1 = (n: number) => Math.round(n * 10) / 10;

function convertWeight(v: string, from: WeightUnit, to: WeightUnit): string {
  if (!v || from === to) return v;
  const n = Number(v);
  if (Number.isNaN(n)) return v;
  const kg = from === "lb" ? n / LB_PER_KG : n;
  return String(round1(to === "lb" ? kg * LB_PER_KG : kg));
}

function convertHeight(v: string, from: HeightUnit, to: HeightUnit): string {
  if (!v || from === to) return v;
  const n = Number(v);
  if (Number.isNaN(n)) return v;
  const cm = from === "m" ? n * 100 : n;
  return String(to === "m" ? Math.round(cm) / 100 : Math.round(cm));
}

// The field shows a rounded value, so an untouched field must resolve to the
// stored measure instead of being parsed back from the text.
function weightInKg(
  text: string,
  unit: WeightUnit,
  stored?: number | null,
): number | null {
  if (!text) return null;
  if (stored != null && text === convertWeight(String(stored), "kg", unit))
    return stored;
  return round1(unit === "lb" ? Number(text) / LB_PER_KG : Number(text));
}

function heightInCm(
  text: string,
  unit: HeightUnit,
  stored?: number | null,
): number | null {
  if (!text) return null;
  if (stored != null && text === convertHeight(String(stored), "cm", unit))
    return stored;
  return Math.round(unit === "m" ? Number(text) * 100 : Number(text));
}

function UnitToggle({
  value,
  options,
  onChange,
  label,
}: {
  value: string;
  options: readonly string[];
  onChange: (v: string) => void;
  label: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex h-[46px] shrink-0 items-center rounded-control border border-border bg-surface p-1"
    >
      {options.map((o) => (
        <button
          key={o}
          type="button"
          aria-pressed={value === o}
          onClick={() => onChange(o)}
          className={[
            "h-full rounded-control px-2.5 font-body text-label-md font-semibold transition-colors duration-150",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus",
            value === o
              ? "bg-action text-on-action"
              : "bg-transparent text-fg hover:text-action",
          ].join(" ")}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

const CHIP_BASE =
  "rounded-control border-2 px-4 font-body text-body-sm font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus";
const CHIP_ON = "border-action bg-accent-subtle text-accent";
const CHIP_OFF = "border-border bg-surface text-fg";
const CARD = "flex flex-col gap-3 rounded-surface border border-border bg-surface p-5";
const CARD_TITLE = "m-0 font-display text-heading-md font-bold text-fg";

type ProfileTab = "personal" | "okroot" | "app";

const PROFILE_TABS: { id: ProfileTab; label: string }[] = [
  { id: "personal", label: "Datos personales" },
  { id: "okroot", label: "Sobre okroot" },
  { id: "app", label: "App y cuenta" },
];

export default function ProfilePage() {
  usePageTitle("Mi perfil");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const { logout } = useAuth();
  const [activeTab, setActiveTab] = useState<ProfileTab>("personal");
  const {
    triggers,
    add: addTrigger,
    remove: removeTrigger,
    isAdding: isAddingTrigger,
    isRemoving: isRemovingTrigger,
    error: triggerError,
  } = useTriggers();

  const [triggerFormOpen, setTriggerFormOpen] = useState(false);
  const [triggerName, setTriggerName] = useState("");
  const [triggerCondition, setTriggerCondition] =
    useState<TriggerCondition>("celiac");
  const [pendingTriggerDelete, setPendingTriggerDelete] = useState<{
    id: number;
    name: string;
  } | null>(null);

  const handleConfirmDeleteTrigger = async () => {
    if (!pendingTriggerDelete) return;
    await removeTrigger(pendingTriggerDelete.id);
    setPendingTriggerDelete(null);
  };

  const handleAddTrigger = async () => {
    if (!triggerName.trim()) return;
    try {
      await addTrigger({
        ingredientName: triggerName.trim(),
        condition: triggerCondition,
      });
      setTriggerName("");
      setTriggerCondition("celiac");
      setTriggerFormOpen(false);
    } catch {
      /* surfaced via hook error */
    }
  };

  const triggerConditionLabel = (c: TriggerCondition): string => {
    if (c === "celiac") return "Celiaquía";
    if (c === "lactose") return "Intolerancia a la lactosa";
    if (c === "diabetes") return "Diabetes";
    return "Personalizado";
  };

  // Read the canonical (camelCase) profile that /auth/me/ populates.
  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl ?? "");
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [conditions, setConditions] = useState<Condition[]>(
    user ? conditionsFromUser(user) : [],
  );
  const [fitGoal, setFitGoal] = useState<string>(user?.fitGoal ?? "none");
  const [birthDate, setBirthDate] = useState(user?.birthDate ?? "");
  const [weightUnit, setWeightUnitState] = useState<WeightUnit>("kg");
  const [heightUnit, setHeightUnitState] = useState<HeightUnit>("cm");
  const [weight, setWeight] = useState(String(user?.weightKg ?? ""));
  const [height, setHeight] = useState(String(user?.heightCm ?? ""));
  const [activity, setActivity] = useState<string>(
    user?.activityLevel ?? "sedentary",
  );
  const [preferLocal, setPreferLocal] = useState(
    user?.preferLocalIngredients ?? false,
  );
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);

  const [savedMessage, setSavedMessage] = useState(SAVED_MESSAGE);

  const differsFrom = useCallback(
    (u: User): boolean =>
      name.trim() !== (u.name ?? "").trim() ||
      email.trim() !== (u.email ?? "").trim() ||
      avatarUrl !== (u.avatarUrl ?? "") ||
      !sameConditions(conditions, conditionsFromUser(u)) ||
      fitGoal !== (u.fitGoal ?? "none") ||
      birthDate !== (u.birthDate ?? "") ||
      weightInKg(weight, weightUnit, u.weightKg) !== (u.weightKg ?? null) ||
      heightInCm(height, heightUnit, u.heightCm) !== (u.heightCm ?? null) ||
      activity !== (u.activityLevel ?? "sedentary") ||
      preferLocal !== (u.preferLocalIngredients ?? false),
    [
      name,
      email,
      avatarUrl,
      conditions,
      fitGoal,
      birthDate,
      weight,
      weightUnit,
      height,
      heightUnit,
      activity,
      preferLocal,
    ],
  );

  // Follow the profile when it is refreshed after mount, unless the form has
  // unsaved edits against the profile it was filled from.
  const lastSyncedUserRef = useRef(user);
  useEffect(() => {
    const prev = lastSyncedUserRef.current;
    if (!user || user === prev) return;
    lastSyncedUserRef.current = user;
    if (prev && differsFrom(prev)) return;
    setName(user.name ?? "");
    setEmail(user.email ?? "");
    setAvatarUrl(user.avatarUrl ?? "");
    setConditions(conditionsFromUser(user));
    setFitGoal(user.fitGoal ?? "none");
    setBirthDate(user.birthDate ?? "");
    setWeight(convertWeight(String(user.weightKg ?? ""), "kg", weightUnit));
    setHeight(convertHeight(String(user.heightCm ?? ""), "cm", heightUnit));
    setActivity(user.activityLevel ?? "sedentary");
    setPreferLocal(user.preferLocalIngredients ?? false);
  }, [user, differsFrom, weightUnit, heightUnit]);

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setAvatarError(null);
    if (!ALLOWED_AVATAR_TYPES.has(file.type)) {
      setAvatarError("Formato no permitido. Usa JPG, PNG o WebP.");
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setAvatarError("La imagen supera el máximo de 5 MB.");
      return;
    }
    try {
      const nextUrl = await readAvatarFile(file);
      setAvatarUrl(nextUrl);
      setSaved(false);
    } catch {
      setAvatarError("No se pudo leer la imagen. Prueba con otro JPG, PNG o WebP.");
    }
  };

  const setWeightUnit = (u: string) => {
    if (u === weightUnit) return;
    const kg = weightInKg(weight, weightUnit, user?.weightKg);
    setWeight(
      kg !== null && kg === user?.weightKg
        ? convertWeight(String(kg), "kg", u as WeightUnit)
        : convertWeight(weight, weightUnit, u as WeightUnit),
    );
    setWeightUnitState(u as WeightUnit);
    setSaved(false);
  };
  const setHeightUnit = (u: string) => {
    if (u === heightUnit) return;
    const cm = heightInCm(height, heightUnit, user?.heightCm);
    setHeight(
      cm !== null && cm === user?.heightCm
        ? convertHeight(String(cm), "cm", u as HeightUnit)
        : convertHeight(height, heightUnit, u as HeightUnit),
    );
    setHeightUnitState(u as HeightUnit);
    setSaved(false);
  };

  const toggleCondition = (id: Condition) => {
    setConditions((c) =>
      c.includes(id) ? c.filter((x) => x !== id) : [...c, id],
    );
    setSaved(false);
  };

  const handleSave = async () => {
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    if (!trimmedName || !trimmedEmail) {
      setSaveError("Nombre y correo son obligatorios.");
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      const updated = await authApi.updateProfile({
        name: trimmedName,
        email: trimmedEmail,
        avatar_url: avatarUrl,
        is_celiaca: conditions.includes("celiaca"),
        is_diabetica: conditions.includes("diabetica"),
        is_lactosa: conditions.includes("lactosa"),
        fit_goal: fitGoal,
        birth_date: birthDate || null,
        age: calculateAgeFromBirthDate(birthDate) ?? (user?.age ?? null),
        weight_kg: weightInKg(weight, weightUnit, user?.weightKg),
        height_cm: heightInCm(height, heightUnit, user?.heightCm),
        activity_level: activity,
        prefer_local_ingredients: preferLocal,
      });
      const emailChanged =
        updated.email.toLowerCase() !== (user?.email ?? "").toLowerCase();
      lastSyncedUserRef.current = updated;
      setUser(updated);
      queryClient.setQueryData(ME_QUERY_KEY, updated);
      setName(updated.name);
      setEmail(updated.email);
      setAvatarUrl(updated.avatarUrl ?? "");
      setSavedMessage(
        emailChanged && updated.isEmailVerified === false
          ? `${SAVED_MESSAGE}. Tu nuevo correo ${updated.email} está pendiente de confirmación: revisa esa bandeja y, si no te llegó el enlace, usa "Reenviar correo".`
          : SAVED_MESSAGE,
      );
      setSaved(true);
      // Both lists are filtered by the profile on the server.
      void queryClient.invalidateQueries({ queryKey: ["recipes"] });
      void queryClient.invalidateQueries({ queryKey: ["market", "base"] });
    } catch (err) {
      setSaveError(
        isApiError(err) ? err.message : "No se pudieron guardar los cambios.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const avatarInitial = (name || user?.name || "A")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  const maxBirthDateIso = (() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 13);
    return d.toISOString().slice(0, 10);
  })();
  const isDirty = user !== null && differsFrom(user);

  return (
    <div className="screen flex min-h-dvh flex-col pb-3">
      <StickyBar left={<BackButton label="Volver" />} />
      <div className="flex flex-1 flex-col gap-[18px] px-5 pt-3 pb-5">
        <div className="flex items-center gap-4 rounded-control border border-border bg-gradient-to-br from-accent-subtle via-surface to-accent-muted/60 p-4 shadow-raised">
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => avatarInputRef.current?.click()}
              aria-label="Cambiar foto de perfil"
              className="relative grid h-[74px] w-[74px] place-items-center overflow-hidden rounded-full bg-gradient-featured font-display text-[26px] font-extrabold tracking-[-0.03em] text-on-action ring-2 ring-focus/25 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
            >
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={name || user?.name || "Foto de perfil"}
                  className="h-full w-full object-cover"
                />
              ) : (
                avatarInitial || "A"
              )}
            </button>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-0.5 -right-0.5 grid h-7 w-7 place-items-center rounded-full border-2 border-surface bg-action text-on-action shadow-sm"
            >
              <Camera size={13} strokeWidth={2} />
            </span>
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleAvatarChange}
              className="sr-only"
            />
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="m-0 truncate font-display text-[24px] font-extrabold tracking-[-0.03em] text-fg">
                {name || user?.name || "Ana"}
              </h1>
              <span
                className={[
                  "inline-flex shrink-0 items-center gap-1 rounded-control px-2.5 py-0.5 font-body text-eyebrow font-bold",
                  user?.isPro
                    ? "bg-action text-on-action shadow-sm"
                    : "bg-accent-subtle text-accent",
                ].join(" ")}
              >
                {user?.isPro && (
                  <Crown size={11} strokeWidth={2.2} aria-hidden="true" />
                )}
                {user?.isPro ? "Plan Pro" : "Plan gratuito"}
              </span>
            </div>
            <span className="truncate font-body text-body-sm font-medium text-fg-soft">
              {email || user?.email}
            </span>
            <span className="font-body text-label-md text-fg-muted">
              Foto: JPG, PNG o WebP · Máx. 5 MB
            </span>
            {avatarUrl && (
              <button
                type="button"
                onClick={() => {
                  setAvatarUrl("");
                  setAvatarError(null);
                  setSaved(false);
                }}
                className="mt-0.5 inline-flex w-fit items-center gap-1 font-body text-label-md font-semibold text-fg-muted transition-colors hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                <Trash2 size={13} strokeWidth={1.8} aria-hidden="true" />
                Quitar foto
              </button>
            )}
          </div>
        </div>

        {avatarError && <Alert variant="destructive">{avatarError}</Alert>}

        <EmailConfirmationNotice key={user?.email} />

        <div
          role="tablist"
          aria-label="Categorías del perfil"
          className="grid grid-cols-3 gap-1 rounded-control border border-border bg-surface p-1"
        >
          {PROFILE_TABS.map(({ id, label }) => {
            const selected = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(id)}
                className={[
                  "rounded-control px-2 py-2 text-center font-body text-label-md font-semibold transition-colors duration-150",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus",
                  selected
                    ? "bg-action text-on-action shadow-sm"
                    : "bg-transparent text-fg-muted hover:text-fg",
                ].join(" ")}
              >
                {label}
              </button>
            );
          })}
        </div>

        {activeTab === "personal" && (
          <>
            <section aria-labelledby="profile-account" className={CARD}>
              <h2 id="profile-account" className={CARD_TITLE}>
                Datos de cuenta
              </h2>
              <Input
                label="Nombre"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setSaved(false);
                }}
                autoComplete="name"
                placeholder="Tu nombre"
              />
              <Input
                label="Correo"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setSaved(false);
                }}
                autoComplete="email"
                placeholder="tu@correo.com"
              />
            </section>

            <ChangePasswordCard />

            <section aria-labelledby="profile-data" className={CARD}>
              <h2 id="profile-data" className={CARD_TITLE}>
                Datos físicos
              </h2>
              {(() => {
                const selectedAge = calculateAgeFromBirthDate(birthDate);
                return (
                  <div className="grid grid-cols-[1.5fr_1fr] items-end gap-3">
                    <DatePickerModal
                      label="Fecha de nacimiento"
                      modalTitle="Fecha de nacimiento"
                      modalDescription="Selecciona tu fecha de nacimiento (mínimo 13 años) para calcular tu edad y gasto diario."
                      max={maxBirthDateIso}
                      value={birthDate}
                      allowClear
                      onChange={(nextDate) => {
                        setBirthDate(nextDate);
                        setSaved(false);
                      }}
                    />
                    <Input
                      label="Edad"
                      value={selectedAge !== null ? String(selectedAge) : ""}
                      placeholder="--"
                      suffix="años"
                      readOnly
                      disabled
                      aria-label="Edad calculada"
                    />
                  </div>
                );
              })()}

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label
                    className="font-body text-label-md font-semibold text-fg-soft"
                    htmlFor="profile-weight"
                  >
                    Peso
                  </label>
                  <div className="flex items-center gap-1.5">
                    <div className="min-w-0 flex-1">
                      <Input
                        id="profile-weight"
                        compact
                        type="number"
                        inputMode="decimal"
                        min={0}
                        value={weight}
                        onChange={(e) => {
                          setWeight(e.target.value);
                          setSaved(false);
                        }}
                        placeholder={weightUnit === "kg" ? "62" : "137"}
                      />
                    </div>
                    <UnitToggle
                      value={weightUnit}
                      options={["kg", "lb"]}
                      onChange={setWeightUnit}
                      label="Unidad de peso"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    className="font-body text-label-md font-semibold text-fg-soft"
                    htmlFor="profile-height"
                  >
                    Altura
                  </label>
                  <div className="flex items-center gap-1.5">
                    <div className="min-w-0 flex-1">
                      <Input
                        id="profile-height"
                        compact
                        type="number"
                        inputMode="decimal"
                        min={0}
                        value={height}
                        onChange={(e) => {
                          setHeight(e.target.value);
                          setSaved(false);
                        }}
                        placeholder={heightUnit === "cm" ? "165" : "1.65"}
                      />
                    </div>
                    <UnitToggle
                      value={heightUnit}
                      options={["cm", "m"]}
                      onChange={setHeightUnit}
                      label="Unidad de altura"
                    />
                  </div>
                </div>
              </div>
            </section>
          </>
        )}

        {activeTab === "okroot" && (
          <>
            <section aria-labelledby="profile-conditions" className={CARD}>
          <h2 id="profile-conditions" className={CARD_TITLE}>
            Mis condiciones
          </h2>
          <div
            role="group"
            aria-label="Condiciones alimentarias"
            className="flex flex-wrap gap-2"
          >
            {CONDITIONS.map(({ id, label }) => {
              const active = conditions.includes(id);
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleCondition(id)}
                  className={`h-10 ${CHIP_BASE} ${active ? CHIP_ON : CHIP_OFF}`}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <span className="font-body text-label-md text-fg-muted">
            Cada escaneo cruza las que tengas activas.
          </span>
        </section>

        <section aria-labelledby="profile-triggers" className={CARD}>
          <h2 id="profile-triggers" className={CARD_TITLE}>
            Ingredientes que evito
          </h2>

          {triggerError && (
            <Alert variant="destructive">
              {triggerError.fields
                ? Object.entries(triggerError.fields)
                    .map(([field, msgs]) => `${field}: ${msgs.join(", ")}`)
                    .join(" · ")
                : triggerError.message}
            </Alert>
          )}

          {triggers.length > 0 ? (
            <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
              {triggers.map((t) => (
                <li
                  key={t.id}
                  title={triggerConditionLabel(t.condition)}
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
                    disabled={isRemovingTrigger}
                    aria-label={`Eliminar ${t.ingredientName}`}
                    className="grid h-[26px] w-[26px] place-items-center rounded-full bg-surface text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-50"
                  >
                    <X size={14} strokeWidth={2} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="m-0 font-body text-label-md text-fg-muted">
              Sin ingredientes registrados.
            </p>
          )}

          {triggerFormOpen ? (
            <div className="flex flex-col gap-2.5">
              <Input
                aria-label="Ingrediente"
                placeholder="Agregar ingrediente"
                value={triggerName}
                onChange={(e) => setTriggerName(e.target.value)}
                autoComplete="off"
              />
              <Select
                label="Motivo"
                value={triggerCondition}
                onChange={(e) =>
                  setTriggerCondition(e.target.value as TriggerCondition)
                }
                options={TRIGGER_CONDITION_OPTIONS}
              />
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  onClick={() => setTriggerFormOpen(false)}
                  fullWidth={false}
                  className="flex-1"
                  icon={<X size={18} strokeWidth={1.8} aria-hidden="true" />}
                >
                  Cancelar
                </Button>
                <Button
                  onClick={handleAddTrigger}
                  disabled={!triggerName.trim() || isAddingTrigger}
                  className="flex-1"
                  icon={<Plus size={18} strokeWidth={1.8} aria-hidden="true" />}
                >
                  {isAddingTrigger ? "Agregando…" : "Agregar"}
                </Button>
              </div>
            </div>
          ) : (
            <Button
              variant="primary"
              onClick={() => setTriggerFormOpen(true)}
              aria-label="Agregar ingrediente a evitar"
              icon={<Plus size={18} strokeWidth={1.8} aria-hidden="true" />}
            >
              Agregar ingrediente
            </Button>
          )}
        </section>

        <section aria-labelledby="profile-goal" className={CARD}>
          <h2 id="profile-goal" className={CARD_TITLE}>
            Objetivo y actividad
          </h2>
          <Select
            label="Objetivo"
            aria-label="Objetivo nutricional"
            value={fitGoal}
            onChange={(e) => {
              setFitGoal(e.target.value);
              setSaved(false);
            }}
            options={FIT_GOAL_SELECT_OPTIONS}
          />
          <Select
            label="Nivel de actividad"
            aria-label="Nivel de actividad física"
            value={activity}
            onChange={(e) => {
              setActivity(e.target.value);
              setSaved(false);
            }}
            options={ACTIVITY_SELECT_OPTIONS}
          />
        </section>

        <section aria-labelledby="profile-recipes" className={CARD}>
          <h2 id="profile-recipes" className={CARD_TITLE}>
            Recetas
          </h2>
          <label className="flex cursor-pointer items-center gap-3 font-body text-body-md text-fg">
            <Checkbox
              checked={preferLocal}
              onChange={(e) => {
                setPreferLocal(e.target.checked);
                setSaved(false);
              }}
            />
            Prefiero recetas con ingredientes locales
          </label>
        </section>
          </>
        )}

        {activeTab === "app" && <AppInstallSection />}
      </div>

      <div className="sticky bottom-3 z-20 mx-3 mt-auto flex flex-col gap-2 rounded-control bg-canvas/90 p-3 shadow-navigation backdrop-blur-[12px]">
        {activeTab !== "app" ? (
          <>
            {saved && (
              <Alert
                variant="success"
                placement="floating"
                autoHideMs={savedMessage === SAVED_MESSAGE ? 2500 : 8000}
                onDismiss={() => setSaved(false)}
              >
                {savedMessage}
              </Alert>
            )}
            {saveError && (
              <Alert
                variant="destructive"
                placement="floating"
                autoHideMs={4000}
                onDismiss={() => setSaveError(null)}
              >
                {saveError}
              </Alert>
            )}
            <Button
              onClick={handleSave}
              disabled={saving || !isDirty}
              aria-busy={saving}
              aria-label="Guardar cambios del perfil"
              icon={<Save size={18} strokeWidth={1.8} aria-hidden="true" />}
            >
              {saving ? "Guardando…" : "Guardar cambios"}
            </Button>
          </>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="secondary"
              onClick={handleSignOut}
              aria-label="Cerrar sesión"
              icon={<LogOut size={18} strokeWidth={1.8} aria-hidden="true" />}
            >
              Cerrar sesión
            </Button>
            <DeleteAccountSection />
          </div>
        )}
      </div>

      <ConfirmSheet
        open={pendingTriggerDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingTriggerDelete(null);
        }}
        title="¿Eliminar ingrediente?"
        description={`Se eliminará "${pendingTriggerDelete?.name ?? ""}" de tus ingredientes a evitar. Esta acción no se puede revertir.`}
        confirmLabel={isRemovingTrigger ? "Eliminando…" : "Eliminar"}
        destructive
        isPending={isRemovingTrigger}
        onConfirm={handleConfirmDeleteTrigger}
      />
    </div>
  );
}
