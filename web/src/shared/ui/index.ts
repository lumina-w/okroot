// The design system lives in the @okroot/ui workspace package. This barrel
// re-exports it next to the components that depend on app state, routing or
// domain types, so screens keep importing from "@/shared/ui".
export * from "@okroot/ui";

export { BackButton } from "@/shared/ui/atoms/BackButton";
export { BottomNav } from "@/shared/ui/organisms/BottomNav";
export { VerdictCard } from "@/shared/ui/organisms/VerdictCard";
export { MealAccordion } from "@/shared/ui/organisms/MealAccordion";
