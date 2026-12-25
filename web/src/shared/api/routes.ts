/**
 * Single source of truth for backend endpoint paths, grouped by domain.
 *
 * `CheckoutProvider` is inlined here (rather than imported from the payments
 * feature) so this shared module never depends on a feature.
 */
type CheckoutProvider = "stripe";

export const apiRoutes = {
  auth: {
    register: "/auth/register/",
    login: "/auth/login/",
    google: "/auth/google/",
    apple: "/auth/apple/",
    refresh: "/auth/refresh/",
    logout: "/auth/logout/",
    passwordReset: "/auth/password-reset/",
    passwordResetConfirm: "/auth/password-reset-confirm/",
    confirmEmail: "/auth/confirm-email/",
    resendConfirmation: "/auth/resend-confirmation/",
    me: "/auth/me/",
    profile: "/auth/profile/",
    onboarding: "/auth/onboarding/",
    setPassword: "/auth/set-password/",
    changePassword: "/auth/change-password/",
    deleteAccount: "/auth/delete-account/",
  },
  diary: {
    day: "/diary/day/",
    entries: "/diary/entries/",
    entry: (id: number) => `/diary/entries/${id}/`,
    week: "/diary/week/",
    health: "/diary/health/",
    healthWeek: "/diary/health/week/",
  },
  recipes: {
    list: "/recipes/",
    recommend: "/recipes/recommend/",
    detail: (id: number) => `/recipes/${id}/`,
    favorite: (id: number) => `/recipes/${id}/favorite/`,
    shoppingList: "/recipes/shopping-list/",
    shoppingItems: "/recipes/shopping-list/items/",
    shoppingItem: (id: number) => `/recipes/shopping-list/items/${id}/`,
  },
  scanner: {
    analyze: "/scanner/analyze/",
    history: "/scanner/history/",
    avoid: "/scanner/avoid/",
    historyDetail: (id: number | string) => `/scanner/history/${id}/`,
  },
  insights: {
    weekly: "/insights/weekly/",
    streak: "/insights/streak/",
    glycemic: "/insights/glycemic/",
    water: "/insights/water/",
    shoppingList: "/insights/shopping-list/",
  },
  triggers: {
    list: "/auth/triggers/",
    add: "/auth/triggers/",
    detail: (id: number) => `/auth/triggers/${id}/`,
  },
  sync: {
    batch: "/sync/batch/",
  },
  market: {
    list: "/market/",
    regenerate: "/market/regenerate/",
    base: "/market/base/",
    items: "/market/items/",
    item: (id: number) => `/market/items/${id}/`,
  },
  payments: {
    subscription: "/payments/subscription/",
    checkout: (provider: CheckoutProvider) => `/payments/checkout/${provider}/`,
  },
} as const;
