import { http, HttpResponse } from "msw";

import { API_BASE_URL } from "@/shared/api";
import type { User, UserProfile } from "@/features/auth/types/auth";

export const fakeUser: User = {
  id: "u_1",
  email: "ana@test.com",
  name: "Ana",
  conditions: [],
  dietary_restrictions: [],
  tdee_override: null,
};

export const fakeProfile: UserProfile = {
  id: 1,
  email: "ana@test.com",
  name: "Ana",
  is_celiaca: false,
  is_diabetica: false,
  is_lactosa: false,
  fit_goal: "none",
  weight_kg: null,
  height_cm: null,
  age: null,
  activity_level: "sedentary",
  tdee_kcal: null,
  daily_calorie_target: null,
  macro_targets: null,
  is_pro: false,
  prefer_local_ingredients: false,
  onboarding_complete: true,
  date_joined: "2024-01-01T00:00:00Z",
  free_monthly_scan_limit: 30,
};

function makeAccess(): string {
  const header = Buffer.from('{"alg":"HS256","typ":"JWT"}').toString(
    "base64url",
  );
  const payload = Buffer.from(
    JSON.stringify({
      exp: Math.floor(Date.now() / 1000) + 3600,
      user_id: "u_1",
    }),
  ).toString("base64url");
  return `${header}.${payload}.sig`;
}

export const fakeAccess = makeAccess();
export const fakeRefresh = "refresh.token.test";

function requireAuth(request: Request): Response | null {
  const auth = request.headers.get("authorization") ?? "";
  if (!auth.startsWith("Bearer ")) {
    return HttpResponse.json({ detail: "Unauthenticated" }, { status: 401 });
  }
  return null;
}

/* ── Shared fixture data ──────────────────────────────────────── */

const fakeDayEntry = {
  id: 1,
  date: "2026-05-19",
  meal_type: "breakfast",
  food_name: "Galletas",
  estimated_calories: 120,
  protein_g: "3.0",
  carbs_g: null,
  fat_g: null,
  fiber_g: null,
  recipe: null,
  notes: null,
  idempotency_key: null,
  synced_at: null,
};

const fakeHealthLog = {
  id: 1,
  date: "2026-05-19",
  skin_status: "clear",
  glucose_mg_dl: "95.0",
  energy_level: 4,
  notes: null,
  created_at: "2026-05-19T00:00:00Z",
  updated_at: "2026-05-19T12:00:00Z",
};

const fakeRecipe = {
  id: 1,
  name: "Avena nocturna con cacao",
  description: "Desayuno saludable",
  meal_type: "breakfast",
  prep_time_min: 10,
  difficulty: "easy",
  calories: 350,
  protein_g: "14.0",
  carbs_g: "50.0",
  fat_g: "8.0",
  fiber_g: "6.0",
  is_sin_tacc: true,
  is_sin_lactosa: false,
  is_sin_azucar: false,
  is_bajo_ig: false,
  ingredients: ["80g avena"],
  steps: ["Mezclar ingredientes"],
  image_url: null,
  requires_specialty_ingredients: false,
  is_favorited: false,
};

const fakeWeeklyDays = Array.from({ length: 7 }, (_, i) => ({
  date: `2026-05-${String(13 + i).padStart(2, "0")}`,
  total_calories: 1700,
  total_protein: "85.0",
  skin_status: null,
  glucose_mg_dl: null,
}));

const fakeGlycemicDays = Array.from({ length: 7 }, (_, i) => ({
  date: `2026-05-${String(13 + i).padStart(2, "0")}`,
  estimated_gl: 17.1,
  classification: "medium",
  total_carbs_g: 50.0,
  has_recipe_data: true,
}));

/* ── Handlers ─────────────────────────────────────────────────── */

export const handlers = [
  /* ── Auth ────────────────────────────────────────────────── */

  http.post(`${API_BASE_URL}/auth/login/`, async ({ request }) => {
    const body = (await request.json()) as {
      email?: string;
      password?: string;
    };
    if (body?.email === "ana@test.com" && body?.password === "good-pass") {
      return HttpResponse.json({
        access: fakeAccess,
        refresh: fakeRefresh,
        user: fakeProfile,
      });
    }
    return HttpResponse.json(
      { detail: "Credenciales inválidas." },
      { status: 401 },
    );
  }),

  http.post(`${API_BASE_URL}/auth/google/`, async ({ request }) => {
    const body = (await request.json()) as { credential?: string };
    if (body.credential !== "valid-google-credential") {
      return HttpResponse.json(
        { error: "Google authentication failed", detail: "Invalid credential" },
        { status: 401 },
      );
    }
    return HttpResponse.json({
      access: fakeAccess,
      refresh: fakeRefresh,
      user: { ...fakeProfile, onboarding_complete: false },
    });
  }),

  http.post(`${API_BASE_URL}/auth/register/`, async ({ request }) => {
    const body = (await request.json()) as {
      email?: string;
      name?: string;
      password?: string;
    };
    if (body?.email === "dup@test.com") {
      return HttpResponse.json(
        { error: "Email ya existe", detail: { email: ["Already in use"] } },
        { status: 400 },
      );
    }
    if (body?.password && body.password.length < 8) {
      return HttpResponse.json(
        {
          error: "Contraseña muy corta",
          detail: { password: ["Mínimo 8 caracteres"] },
        },
        { status: 400 },
      );
    }
    return HttpResponse.json(
      {
        access: fakeAccess,
        refresh: fakeRefresh,
        user: {
          ...fakeProfile,
          email: body?.email ?? fakeProfile.email,
          name: body?.name ?? fakeProfile.name,
          onboarding_complete: false,
        },
      },
      { status: 201 },
    );
  }),

  http.post(`${API_BASE_URL}/auth/password-reset/`, () =>
    HttpResponse.json({ data: null, message: "Reset email sent." }),
  ),

  http.post(
    `${API_BASE_URL}/auth/password-reset-confirm/`,
    async ({ request }) => {
      const body = (await request.json()) as {
        uid?: string;
        token?: string;
        new_password?: string;
      };
      if (
        body.uid === "valid-uid" &&
        body.token === "valid-token" &&
        (body.new_password?.length ?? 0) >= 8
      ) {
        return HttpResponse.json({
          data: null,
          message: "Password reset successful.",
        });
      }
      return HttpResponse.json(
        {
          error: "Invalid or expired token",
          detail: "El link de restablecimiento no es válido o expiró.",
        },
        { status: 400 },
      );
    },
  ),

  http.post(`${API_BASE_URL}/auth/resend-confirmation/`, ({ request }) => {
    const unauth = requireAuth(request);
    if (unauth) return unauth;
    return HttpResponse.json({
      data: { sent: true },
      message: "Confirmation email sent.",
    });
  }),

  http.post(`${API_BASE_URL}/auth/refresh/`, async ({ request }) => {
    const body = (await request.json()) as { refresh?: string };
    if (body?.refresh === fakeRefresh) {
      return HttpResponse.json({ access: makeAccess(), refresh: fakeRefresh });
    }
    return HttpResponse.json(
      { detail: "Token invalid", code: "token_not_valid" },
      { status: 401 },
    );
  }),

  http.post(
    `${API_BASE_URL}/auth/logout/`,
    () => new HttpResponse(null, { status: 204 }),
  ),

  http.get(`${API_BASE_URL}/auth/me/`, ({ request }) => {
    const unauth = requireAuth(request);
    if (unauth) return unauth;
    return HttpResponse.json({
      data: fakeProfile,
      message: "User profile retrieved.",
    });
  }),

  http.post(`${API_BASE_URL}/auth/onboarding/`, async ({ request }) => {
    const unauth = requireAuth(request);
    if (unauth) return unauth;
    return HttpResponse.json({
      data: { ...fakeProfile, onboarding_complete: true },
    });
  }),

  /* ── Triggers ─────────────────────────────────────────────── */

  http.get(`${API_BASE_URL}/auth/triggers/`, () =>
    HttpResponse.json({
      data: [
        {
          id: 1,
          ingredient_name: "Maní",
          condition: "celiac",
          confirmed: true,
        },
        {
          id: 2,
          ingredient_name: "Leche",
          condition: "lactose",
          confirmed: true,
        },
      ],
      message: "Triggers retrieved.",
    }),
  ),

  /* ── Diary ────────────────────────────────────────────────── */

  http.get(`${API_BASE_URL}/diary/day/`, ({ request }) => {
    const unauth = requireAuth(request);
    if (unauth) return unauth;
    const url = new URL(request.url);
    const date = url.searchParams.get("date") ?? "2026-05-19";
    return HttpResponse.json({
      data: {
        id: 1,
        date,
        entries: [{ ...fakeDayEntry, date }],
        total_calories: 120,
        total_protein: "3.0",
        total_carbs: "0.0",
        total_fat: "0.0",
        total_fiber: "0.0",
      },
      message: "Day log retrieved.",
    });
  }),

  http.post(`${API_BASE_URL}/diary/entries/`, async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>;
    if (!body.meal_type || !body.food_name) {
      return HttpResponse.json(
        { error: "meal_type and food_name required" },
        { status: 400 },
      );
    }
    return HttpResponse.json(
      {
        data: {
          id: 1,
          date: body.date ?? "2026-05-19",
          meal_type: body.meal_type,
          food_name: body.food_name,
          estimated_calories: body.estimated_calories ?? null,
          protein_g: body.protein_g ?? null,
          carbs_g: body.carbs_g ?? null,
          fat_g: body.fat_g ?? null,
          fiber_g: null,
          recipe: null,
          notes: null,
          idempotency_key: body.idempotency_key ?? null,
          synced_at: null,
        },
      },
      { status: 201 },
    );
  }),

  http.patch(
    `${API_BASE_URL}/diary/entries/:id/`,
    async ({ params, request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      return HttpResponse.json({
        data: {
          id: Number(params.id),
          date: "2026-05-19",
          meal_type: body.meal_type ?? "lunch",
          food_name: body.food_name ?? "",
          estimated_calories: body.estimated_calories ?? null,
          protein_g: body.protein_g ?? null,
          carbs_g: body.carbs_g ?? null,
          fat_g: body.fat_g ?? null,
          fiber_g: null,
          recipe: null,
          notes: null,
          idempotency_key: null,
          synced_at: null,
        },
      });
    },
  ),

  http.delete(`${API_BASE_URL}/diary/entries/:id/`, ({ params }) => {
    if (String(params.id) === "666") {
      return HttpResponse.json({ detail: "Forbidden" }, { status: 403 });
    }
    return new HttpResponse(null, { status: 204 });
  }),

  http.get(`${API_BASE_URL}/diary/week/`, () =>
    HttpResponse.json({
      data: {
        days: [
          {
            date: "2026-05-19",
            total_calories: 1200,
            total_protein: "90.0",
            total_carbs: "0.0",
            total_fat: "0.0",
            total_fiber: "0.0",
            entries_count: 3,
          },
        ],
      },
      message: "Week summary retrieved.",
    }),
  ),

  http.get(`${API_BASE_URL}/diary/health/`, () =>
    HttpResponse.json({
      data: fakeHealthLog,
      message: "Health log retrieved.",
    }),
  ),

  http.post(`${API_BASE_URL}/diary/health/`, async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>;
    return HttpResponse.json(
      {
        data: {
          id: 5,
          date: body.date ?? "2026-05-19",
          skin_status: body.skin_status ?? null,
          glucose_mg_dl: body.glucose_mg_dl ?? null,
          energy_level: body.energy_level ?? null,
          notes: body.notes ?? null,
          created_at: "2026-05-19T00:00:00Z",
          updated_at: "2026-05-19T12:00:00Z",
        },
      },
      { status: 201 },
    );
  }),

  http.get(`${API_BASE_URL}/diary/health/week/`, () =>
    HttpResponse.json({
      data: { days: [fakeHealthLog], avg_glucose: 95 },
      message: "Health week retrieved.",
    }),
  ),

  /* ── Recipes: shopping-list and recommend MUST precede :id ─────────────── */

  http.get(`${API_BASE_URL}/recipes/shopping-list/`, () =>
    HttpResponse.json({
      data: {
        ingredients: ["80g avena", "1 taza leche"],
        recipes_included: [
          {
            recipe_id: 1,
            recipe_name: "Avena nocturna",
            ingredients_from_recipe: ["80g avena"],
          },
          {
            recipe_id: 2,
            recipe_name: "Otra receta",
            ingredients_from_recipe: ["1 taza leche"],
          },
        ],
      },
      message: "Shopping list generated.",
    }),
  ),

  http.get(`${API_BASE_URL}/recipes/recommend/`, () =>
    HttpResponse.json({
      data: [
        {
          id: 5,
          name: "Bowl de quinoa",
          description: "Almuerzo completo",
          meal_type: "lunch",
          difficulty: "easy",
          prep_time_min: 25,
          image_url: null,
          requires_specialty_ingredients: false,
          macros: {
            calories: 420,
            protein_g: 24.6,
            carbs_g: 48,
            fat_g: 12,
            fiber_g: 8,
          },
          dietary: {
            is_sin_tacc: true,
            is_sin_lactosa: true,
            is_sin_azucar: true,
            is_bajo_ig: true,
          },
          is_favorited: false,
        },
      ],
      message: "Top recommendations.",
    }),
  ),

  http.get(`${API_BASE_URL}/recipes/`, () =>
    HttpResponse.json({
      count: 1,
      next: `${API_BASE_URL}/recipes/?page=2`,
      previous: null,
      results: [fakeRecipe],
      glycemic_note: "Atención: receta moderada en azúcar",
    }),
  ),

  http.get(`${API_BASE_URL}/recipes/:id/`, ({ params }) => {
    if (String(params.id) === "999") {
      return HttpResponse.json({ detail: "Not found" }, { status: 404 });
    }
    return HttpResponse.json({
      data: { ...fakeRecipe, id: Number(params.id) },
      message: "Recipe retrieved.",
    });
  }),

  http.delete(
    `${API_BASE_URL}/recipes/:id/favorite/`,
    () => new HttpResponse(null, { status: 204 }),
  ),

  /* ── Scanner ──────────────────────────────────────────────── */

  http.post(`${API_BASE_URL}/scanner/analyze/`, () =>
    HttpResponse.json({
      data: {
        id: 1,
        verdict: "no",
        risk_level: "contains",
        analysis_text: "Contiene gluten.",
        triggered_conditions: ["celiac"],
        scanned_at: new Date().toISOString(),
      },
      scans_remaining: 9,
      quota_limit: 10,
    }),
  ),

  http.get(`${API_BASE_URL}/scanner/history/`, () =>
    HttpResponse.json({
      count: 2,
      next: null,
      previous: null,
      results: [
        {
          id: 7,
          product_name: "Galletas de arroz",
          brand: "Marca X",
          verdict: "ok",
          risk_level: "safe",
          analysis_text: "Sin TACC.",
          triggered_conditions: [],
          created_at: "2026-05-24T14:03:11Z",
        },
        {
          id: 6,
          product_name: "Pan lactal",
          brand: "",
          verdict: "no",
          risk_level: "contains",
          analysis_text: "Contiene gluten.",
          triggered_conditions: ["celiac"],
          created_at: "2026-05-23T10:00:00Z",
        },
      ],
    }),
  ),

  http.delete(
    `${API_BASE_URL}/scanner/history/:id/`,
    () => new HttpResponse(null, { status: 204 }),
  ),

  /* ── Insights ─────────────────────────────────────────────── */

  http.get(`${API_BASE_URL}/insights/weekly/`, () =>
    HttpResponse.json({
      data: {
        date_from: "2026-05-13",
        date_to: "2026-05-19",
        days: fakeWeeklyDays,
        avg_calories: 1700,
        avg_protein: 85.7,
        avg_carbs: 200.0,
        avg_fat: 60.0,
        avg_fiber: 20.0,
        days_on_target_calories: 5,
        days_on_target_protein: 7,
        days_logged: 7,
        current_streak: 7,
        alerts: ["Proteína baja ayer", "Hidratación deficiente"],
        skin_alert: {
          days_count: 2,
          top_foods: ["Pan", "Galletas"],
          message: "Posibles alimentos que irritan la piel",
        },
        avg_glucose: 99,
      },
      message: "Weekly summary retrieved.",
    }),
  ),

  http.get(`${API_BASE_URL}/insights/streak/`, () =>
    HttpResponse.json({
      data: {
        current_streak: 7,
        longest_streak: 14,
        last_logged: "2026-05-19",
      },
      message: "Streak retrieved.",
    }),
  ),

  http.get(`${API_BASE_URL}/insights/glycemic/`, () =>
    HttpResponse.json({
      data: {
        days: fakeGlycemicDays,
        weekly_avg_gl: 17.1,
        weekly_classification: "medium",
        alert: "Dos días con carga alta esta semana",
      },
      message: "Glycemic data retrieved.",
    }),
  ),

  http.get(`${API_BASE_URL}/insights/water/`, () =>
    HttpResponse.json({
      data: {
        id: 1,
        date: "2026-05-19",
        glasses: 4,
        goal_reached: false,
        percentage: 50,
      },
      message: "Water log retrieved.",
    }),
  ),

  http.get(`${API_BASE_URL}/insights/shopping-list/`, () =>
    HttpResponse.json({
      recipes_included: [
        { id: 1, name: "Avena nocturna" },
        { id: 2, name: "Ensalada de lentejas" },
      ],
      ingredients: ["80g avena", "1 taza leche", "200g lentejas"],
    }),
  ),

  /* ── Payments / subscription ──────────────────────────────── */

  http.get(`${API_BASE_URL}/payments/subscription/`, () =>
    HttpResponse.json({
      data: {
        plan: "free",
        status: "active",
        is_pro: false,
        current_period_end: null,
        period_end: null,
        scans_used: 3,
        scans_limit: 30,
        scans_remaining: 27,
        period: "monthly",
        resets_at: "2026-06-01T00:00:00Z",
      },
      message: "Suscripción obtenida.",
    }),
  ),

  http.get(`${API_BASE_URL}/payments/plans/`, () =>
    HttpResponse.json({
      plans: [
        {
          id: "free",
          name: "Free",
          price_amount: 0,
          price_currency: "USD",
          interval: null,
          features: [],
        },
        {
          id: "pro",
          name: "Pro",
          price_amount: 4.99,
          price_currency: "USD",
          interval: "month",
          features: ["Escaneos ilimitados"],
        },
      ],
    }),
  ),

  http.post(`${API_BASE_URL}/payments/checkout/stripe/`, () =>
    HttpResponse.json({
      data: { checkout_url: "https://stripe.example/cs_test_123" },
      message: "Checkout created.",
    }),
  ),

  /* ── Market ─────────────────────────────────────────────── */

  http.get(`${API_BASE_URL}/market/`, ({ request }) => {
    const unauth = requireAuth(request);
    if (unauth) return unauth;
    return HttpResponse.json({
      data: {
        id: 1,
        week_start: "2026-06-01",
        generated_at: "2026-06-01T00:00:00Z",
        items: [
          {
            id: 1,
            name: "Pechuga de pollo",
            quantity: 1,
            unit: "kg",
            source: "base",
            base_food: { id: 1, name: "Pechuga de pollo", category: "protein" },
            is_purchased: false,
          },
          {
            id: 2,
            name: "Plátanos",
            quantity: 6,
            unit: "unidades",
            source: "base",
            base_food: { id: 3, name: "Plátanos", category: "fruit" },
            is_purchased: true,
          },
          {
            id: 3,
            name: "Arroz integral",
            quantity: 1,
            unit: "kg",
            source: "custom",
            base_food: null,
            is_purchased: false,
          },
        ],
      },
    });
  }),

  http.post(`${API_BASE_URL}/market/regenerate/`, ({ request }) => {
    const unauth = requireAuth(request);
    if (unauth) return unauth;
    return HttpResponse.json({
      data: {
        id: 2,
        week_start: "2026-06-01",
        generated_at: "2026-06-01T00:00:00Z",
        items: [
          {
            id: 4,
            name: "Salmón",
            quantity: 500,
            unit: "g",
            source: "base",
            base_food: { id: 4, name: "Salmón", category: "protein" },
            is_purchased: false,
          },
          {
            id: 5,
            name: "Espinacas",
            quantity: 1,
            unit: "manojo",
            source: "base",
            base_food: { id: 5, name: "Espinacas", category: "vegetable" },
            is_purchased: false,
          },
        ],
      },
    });
  }),

  http.get(`${API_BASE_URL}/market/base/`, ({ request }) => {
    const unauth = requireAuth(request);
    if (unauth) return unauth;
    return HttpResponse.json({
      data: [
        { id: 1, name: "Pechuga de pollo", category: "protein" },
        { id: 2, name: "Arroz integral", category: "grain" },
        { id: 3, name: "Plátanos", category: "fruit" },
      ],
    });
  }),

  http.post(`${API_BASE_URL}/market/items/`, async ({ request }) => {
    const unauth = requireAuth(request);
    if (unauth) return unauth;
    const body = (await request.json()) as Record<string, unknown>;
    return HttpResponse.json(
      {
        data: {
          id: 10,
          name: body.name ?? "Nuevo ítem",
          quantity: body.quantity ?? null,
          unit: body.unit ?? null,
          base_food: null,
          is_purchased: false,
          source: "custom",
        },
      },
      { status: 201 },
    );
  }),

  http.patch(
    `${API_BASE_URL}/market/items/:id/`,
    async ({ params, request }) => {
      const unauth = requireAuth(request);
      if (unauth) return unauth;
      const body = (await request.json()) as Record<string, unknown>;
      return HttpResponse.json({
        data: {
          id: Number(params.id),
          name: body.name ?? "Item actualizado",
          quantity: body.quantity ?? null,
          unit: body.unit ?? null,
          base_food: null,
          is_purchased: body.is_purchased ?? false,
          source: "custom",
        },
      });
    },
  ),

  http.delete(`${API_BASE_URL}/market/items/:id/`, ({ params }) => {
    if (String(params.id) === "666") {
      return HttpResponse.json({ detail: "Forbidden" }, { status: 403 });
    }
    return new HttpResponse(null, { status: 204 });
  }),
];
