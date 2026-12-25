import { useCallback } from "react";
import {
  useMutation,
  useQueryClient,
  type UseMutationResult,
} from "@tanstack/react-query";

import { isApiError } from "@/shared/api";
import { scannerApi } from "@/features/scanner/api/scannerApi";
import { useScannerStore } from "@/features/scanner/stores/scanner";
import {
  generateIdempotencyKey,
  savePendingOp,
  saveScanToCache,
} from "@/shared/db/db";
import { sendOrQueue } from "@/shared/sync/sendOrQueue";
import {
  assessImageQuality,
  fileToBase64,
  getMediaType,
  validateImageFile,
} from "@/shared/lib/imageUtils";
import {
  mapScanEntry,
  mapScanEntryToScanResult,
} from "@/features/scanner/mappers/scannerMapper";
import type { ApiError } from "@/shared/types/http";
import type {
  AnalyzeResponse,
  ScanResultDomain,
} from "@/features/scanner/types/scanner";

export interface ScannerError extends ApiError {
  validation?: boolean;
}

export interface UseScannerResult {
  analyze: (file: File) => Promise<AnalyzeResponse>;
  result: ScanResultDomain | undefined;
  isPending: boolean;
  error: ScannerError | null;
  reset: () => void;
  mutation: UseMutationResult<AnalyzeResponse, ScannerError, File>;
}

function validationError(message: string): ScannerError {
  return {
    status: 0,
    code: "validation_error",
    message,
    validation: true,
  };
}

export function useScanner(): UseScannerResult {
  const queryClient = useQueryClient();

  const mutation = useMutation<AnalyzeResponse, ScannerError, File>({
    mutationFn: async (file: File) => {
      const v = validateImageFile(file);
      if (!v.valid) throw validationError(v.error ?? "Imagen inválida");

      const q = await assessImageQuality(file);
      if (!q.valid)
        throw validationError(q.error ?? "No se pudo leer la imagen");

      const image_base64 = await fileToBase64(file);
      const media_type = getMediaType(file);
      const idempotency_key = generateIdempotencyKey();

      return sendOrQueue<AnalyzeResponse>({
        send: () =>
          scannerApi.analyze({ image_base64, media_type, idempotency_key }),
        queue: async () => {
          await savePendingOp({
            idempotencyKey: idempotency_key,
            type: "scan",
            endpoint: "/scanner/analyze/",
            payload: { image_base64, media_type },
          });
          // Saved, but there is no verdict to show until it is processed.
          const err: ScannerError = {
            status: 0,
            code: "offline",
            message:
              "Sin conexión. Tu escaneo se procesará cuando vuelva la red.",
          };
          throw err;
        },
      });
    },
    onSuccess: (res) => {
      void saveScanToCache(res.data).catch(() => {});
      useScannerStore.getState().setResult(mapScanEntryToScanResult(res.data));
      void queryClient.invalidateQueries({ queryKey: ["scans"] });
      // Backend owns the monthly quota — refresh it after a successful scan.
      void queryClient.invalidateQueries({ queryKey: ["subscription"] });
    },
    onError: (err) => {
      if (isApiError(err) && err.status === 429) {
        void queryClient.invalidateQueries({ queryKey: ["subscription"] });
      }
    },
  });

  const analyze = useCallback(
    (file: File) => mutation.mutateAsync(file),
    [mutation],
  );

  const reset = useCallback(() => {
    mutation.reset();
  }, [mutation]);

  return {
    analyze,
    result: mutation.data ? mapScanEntry(mutation.data.data) : undefined,
    isPending: mutation.isPending,
    error: mutation.error,
    reset,
    mutation,
  };
}
