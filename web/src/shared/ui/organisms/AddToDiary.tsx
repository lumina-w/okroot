import { useState } from "react";
import { Plus } from "lucide-react";
import { Alert, Button, ConfirmSheet, Sheet } from "@okroot/ui";

import { isApiError } from "@/shared/api";
import { useAddMeal } from "@/shared/hooks/useAddMeal";
import type { MealDraft, ScanConfirmation } from "@/shared/hooks/scanMeal";
import { MEAL_TYPE_LABEL } from "@/shared/lib/constants";
import { MEAL_TYPES, type MealType } from "@/shared/types";

interface AddToDiaryProps {
  meal: MealDraft;
  /** Highlighted option in the picker. */
  suggested?: MealType;
  /** Asked before the picker opens. */
  confirmation?: ScanConfirmation | null;
  variant?: "primary" | "secondary";
}

/** Button that logs a food in today's diary after picking the meal. */
export function AddToDiary({
  meal,
  suggested,
  confirmation = null,
  variant = "primary",
}: AddToDiaryProps) {
  const { addMeal, isAddingMeal } = useAddMeal();
  const [step, setStep] = useState<"idle" | "confirm" | "pick">("idle");
  const [addedTo, setAddedTo] = useState<MealType | null>(null);
  const [error, setError] = useState<string | null>(null);

  const start = () => {
    setError(null);
    setStep(confirmation ? "confirm" : "pick");
  };

  const add = async (mealType: MealType) => {
    setError(null);
    try {
      await addMeal({ ...meal, mealType });
      setAddedTo(mealType);
      setStep("idle");
    } catch (err) {
      setError(
        isApiError(err) ? err.message : "Error al guardar en el diario.",
      );
    }
  };

  if (addedTo) {
    return (
      <Alert variant="success">Agregado a {MEAL_TYPE_LABEL[addedTo]}</Alert>
    );
  }

  return (
    <>
      <Button
        size="lg"
        variant={variant}
        icon={<Plus size={18} strokeWidth={1.8} aria-hidden="true" />}
        onClick={start}
      >
        Agregar al diario
      </Button>

      {confirmation && (
        <ConfirmSheet
          open={step === "confirm"}
          onOpenChange={(open) => {
            if (!open) setStep("idle");
          }}
          title={confirmation.title}
          description={confirmation.description}
          confirmLabel="Sí, registrar"
          onConfirm={() => setStep("pick")}
        />
      )}

      <Sheet
        open={step === "pick"}
        onOpenChange={(open) => {
          if (!open) setStep("idle");
        }}
        title="¿A qué comida agregamos?"
      >
        <div
          className="flex flex-col gap-2"
          role="group"
          aria-label="Selecciona la comida"
        >
          {MEAL_TYPES.map((type) => (
            <Button
              key={type}
              variant={type === suggested ? "primary" : "secondary"}
              disabled={isAddingMeal}
              onClick={() => void add(type)}
            >
              {MEAL_TYPE_LABEL[type]}
              {type === suggested && " · sugerido"}
            </Button>
          ))}
        </div>
        {error && <Alert variant="destructive">{error}</Alert>}
      </Sheet>
    </>
  );
}
