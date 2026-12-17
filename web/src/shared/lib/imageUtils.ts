export type SupportedMediaType = "image/jpeg" | "image/png" | "image/webp";

const ALLOWED_TYPES: SupportedMediaType[] = [
  "image/jpeg",
  "image/png",
  "image/webp",
];
const MAX_SIZE_BYTES = 5 * 1024 * 1024;

export async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== "string") {
        reject(new Error("FileReader returned non-string result"));
        return;
      }
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () =>
      reject(reader.error ?? new Error("FileReader error"));
    reader.readAsDataURL(file);
  });
}

export function getMediaType(file: File): SupportedMediaType {
  if (
    file.type === "image/jpeg" ||
    file.type === "image/png" ||
    file.type === "image/webp"
  ) {
    return file.type;
  }
  return "image/jpeg";
}

export interface ImageValidation {
  valid: boolean;
  error?: string;
}

export function validateImageFile(file: File): ImageValidation {
  if (!ALLOWED_TYPES.includes(file.type as SupportedMediaType)) {
    return { valid: false, error: "Solo .jpg, .png, .webp permitidos" };
  }
  if (file.size > MAX_SIZE_BYTES) {
    return { valid: false, error: "Imagen > 5MB" };
  }
  return { valid: true };
}

/**
 * Decode the image to read its pixel dimensions via createImageBitmap (fast,
 * promise-based, supported by all modern mobile browsers). Returns null when
 * unavailable or on decode failure so callers fail-open instead of blocking a
 * legitimate scan.
 */
export async function getImageDimensions(
  file: File,
): Promise<{ width: number; height: number } | null> {
  if (typeof createImageBitmap !== "function") return null;
  try {
    const bmp = await createImageBitmap(file);
    const dims = { width: bmp.width, height: bmp.height };
    bmp.close?.();
    return dims;
  } catch {
    return null;
  }
}

/** Min pixels on the shorter side to have a chance at reading a label. */
export const MIN_QUALITY_DIMENSION = 500;

/**
 * Pre-flight quality gate. Catches the most common readability killer we can
 * detect client-side — too-low resolution — and explains exactly why, so the
 * user never burns a scan only to get an "unknown" verdict. Blur/glare/lighting
 * can only be judged server-side; those come back in the verdict reason.
 */
export async function assessImageQuality(file: File): Promise<ImageValidation> {
  const dims = await getImageDimensions(file);
  if (!dims) return { valid: true }; // can't measure → don't block
  const shorter = Math.min(dims.width, dims.height);
  if (shorter < MIN_QUALITY_DIMENSION) {
    return {
      valid: false,
      error: `La imagen tiene muy baja resolución (${dims.width}×${dims.height} px). Acercá la cámara a la etiqueta, enfocá la lista de ingredientes y asegurá buena luz.`,
    };
  }
  return { valid: true };
}
