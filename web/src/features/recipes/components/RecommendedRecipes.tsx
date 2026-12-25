import { useNavigate } from "react-router-dom";
import { ArrowRight } from "lucide-react";

import { Button, Card } from "@/shared/ui";
import { useRecommendedRecipes } from "@/features/recipes/hooks/useRecommendedRecipes";

/** Optional block: renders nothing while loading, on error or when empty. */
export function RecommendedRecipes() {
  const navigate = useNavigate();
  const { data, isError } = useRecommendedRecipes();
  if (isError || !data?.length) return null;

  return (
    <section
      aria-labelledby="recommended-recipes"
      className="flex flex-col gap-2.5"
    >
      <h2
        id="recommended-recipes"
        className="m-0 font-display text-heading-md font-bold text-fg"
      >
        Para ti
      </h2>
      <ul className="-mx-5 my-0 flex list-none gap-2.5 overflow-x-auto px-5 py-1">
        {data.map((recipe) => (
          <Card
            as="li"
            key={recipe.id}
            padding="p-4"
            className="flex w-56 shrink-0 flex-col gap-2.5"
          >
            <h3 className="m-0 font-display text-body-lg font-bold text-fg">
              {recipe.name}
            </h3>
            <p className="m-0 flex-1 font-body text-label-md text-fg-muted">
              {recipe.prepTimeMin} min · {recipe.calories} kcal ·{" "}
              {Math.round(recipe.proteinG)} g prot
            </p>
            <Button
              variant="secondary"
              onClick={() => navigate(`/recipes/${recipe.id}`)}
              aria-label={`Ver receta recomendada ${recipe.name}`}
              icon={<ArrowRight size={16} strokeWidth={1.8} />}
            >
              Ver receta
            </Button>
          </Card>
        ))}
      </ul>
    </section>
  );
}
