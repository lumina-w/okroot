import { isApiError } from "@/shared/api/client";

/**
 * Maps any thrown API or runtime error into a clear, user-facing Spanish
 * message without blaming the network when the server responded with 4xx/5xx.
 */
export function formatApiError(
  err: unknown,
  fallback = "Ocurrió un error inesperado.",
): string {
  if (isApiError(err)) {
    if (err.status === 0) {
      return "No pudimos conectar con el servidor. Revisa tu conexión e intenta de nuevo.";
    }
    if (err.status === 401) {
      return "Tu sesión expiró. Inicia sesión nuevamente.";
    }
    if (err.status === 403) {
      return "No tienes permiso para acceder a esta información.";
    }
    if (err.status >= 500) {
      return "Error del servidor. Intenta de nuevo en unos momentos.";
    }
    return err.message || fallback;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}
