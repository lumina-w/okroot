import { recipesApi } from "@/features/recipes/api/recipesApi";
import { useAuthStore } from "@/features/auth/stores/auth";
import type {
  Recipe,
  RecipeFilters,
  RecipeListResponse,
} from "@/features/recipes/types/recipes";
import { connectivityManager } from "@/shared/connectivity/connectivity";
import {
  db,
  dropPendingOps,
  generateIdempotencyKey,
  getCachedRecipe,
  getQueuedOps,
  replacePendingOp,
  saveRecipeToCache,
  saveRecipesToCache,
} from "@/shared/db/db";
import { isNetworkError, sendOrQueue } from "@/shared/sync/sendOrQueue";
import { syncManager } from "@/shared/sync/SyncManager";
import type { PendingOp } from "@/shared/types/sync";

/** Same page size as the API, so pages line up when the network drops. */
const PAGE_SIZE = 12;

const isFavoriteOf = (recipeId: number) => (op: PendingOp) =>
  op.payload.recipe_id === recipeId;

/** Draws the favorites still waiting to sync over what the server returned. */
async function withQueuedFavorites(recipes: Recipe[]): Promise<Recipe[]> {
  const ops = await getQueuedOps("favorite").catch(() => []);
  if (ops.length === 0) return recipes;
  // Oldest first: the last change of each recipe wins.
  const queued = new Map(
    ops.map((op) => [op.payload.recipe_id, op.payload.op !== "remove"]),
  );
  return recipes.map((r) => ({
    ...r,
    isFavorited: queued.get(r.id) ?? r.isFavorited,
  }));
}

/**
 * The cache may hold recipes downloaded before the user changed a condition.
 * Only the server filters by it normally, so repeat that filter offline.
 */
function isSafeForUser(r: Recipe): boolean {
  const user = useAuthStore.getState().user;
  return (
    (!user?.isCeliaca || r.isSinTacc) &&
    (!user?.isLactosa || r.isSinLactosa) &&
    (!user?.isDiabetica || r.isSinAzucar) &&
    (!user?.preferLocalIngredients || !r.requiresSpecialtyIngredients)
  );
}

function matches(r: Recipe, f: RecipeFilters): boolean {
  return (
    (!f.mealType || r.mealType === f.mealType) &&
    (f.minProtein == null || Number(r.proteinG) >= f.minProtein) &&
    (f.maxPrep == null || r.prepTimeMin <= f.maxPrep) &&
    (!f.difficulty || r.difficulty === f.difficulty) &&
    (!f.bajoIg || r.isBajoIg) &&
    (!f.favoritesOnly || r.isFavorited) &&
    (!f.localOnly || !r.requiresSpecialtyIngredients)
  );
}

async function listFromCache(
  filters: RecipeFilters,
): Promise<RecipeListResponse | null> {
  // Goes through the helper that empties a cache owned by another account.
  await getCachedRecipe(0);
  const safe = (await db.recipes.toArray()).filter(isSafeForUser);
  if (safe.length === 0) return null;
  const found = (await withQueuedFavorites(safe))
    .filter((r) => matches(r, filters))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
  const page = filters.page ?? 1;
  const end = page * PAGE_SIZE;
  return {
    count: found.length,
    next: end < found.length ? "cache" : null,
    previous: page > 1 ? "cache" : null,
    results: found.slice(end - PAGE_SIZE, end),
    fromCache: true,
  };
}

/** `shown` is the list already on screen, kept when the refetch has no network. */
export async function loadRecipes(
  filters: RecipeFilters,
  shown?: RecipeListResponse,
): Promise<RecipeListResponse> {
  let list: RecipeListResponse;
  try {
    list = await recipesApi.list(filters);
  } catch (err) {
    if (!isNetworkError(err)) throw err;
    if (shown) return { ...shown, fromCache: true };
    const cached = await listFromCache(filters).catch(() => null);
    if (cached) return cached;
    throw err;
  }
  const results = await withQueuedFavorites(list.results);
  await saveRecipesToCache(results).catch(() => {});
  return {
    ...list,
    results: filters.favoritesOnly
      ? results.filter((r) => r.isFavorited)
      : results,
  };
}

export async function loadRecipe(id: number): Promise<Recipe> {
  let recipe: Recipe;
  try {
    recipe = await recipesApi.getDetail(id);
  } catch (err) {
    if (!isNetworkError(err)) throw err;
    const cached = await getCachedRecipe(id).catch(() => undefined);
    if (!cached || !isSafeForUser(cached)) throw err;
    return (await withQueuedFavorites([cached]))[0];
  }
  const [current] = await withQueuedFavorites([recipe]);
  await saveRecipeToCache(current).catch(() => {});
  return current;
}

/** Resolves to true when the change was queued instead of sent. */
export async function changeFavorite(
  recipeId: number,
  favorited: boolean,
): Promise<boolean> {
  const isSame = isFavoriteOf(recipeId);
  const waiting = await getQueuedOps("favorite").catch(() => []);
  const queued = await sendOrQueue<boolean>({
    // A direct request would overtake the older change and then be undone by it.
    queueOnly: waiting.some(isSame),
    send: async () => {
      if (favorited) await recipesApi.addFavorite(recipeId);
      else await recipesApi.removeFavorite(recipeId);
      await dropPendingOps("favorite", isSame).catch(() => {});
      return false;
    },
    queue: async () => {
      await replacePendingOp("favorite", isSame, {
        type: "favorite",
        idempotencyKey: generateIdempotencyKey(),
        payload: { op: favorited ? "add" : "remove", recipe_id: recipeId },
      });
      return true;
    },
  });
  const cached = await getCachedRecipe(recipeId).catch(() => undefined);
  if (cached) {
    await saveRecipeToCache({ ...cached, isFavorited: favorited }).catch(
      () => {},
    );
  }
  if (queued && connectivityManager.isOnline())
    void syncManager.syncAfterCurrent();
  return queued;
}
