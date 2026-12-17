import { useQuery } from "@tanstack/react-query";

import { scannerApi } from "@/features/scanner/api/scannerApi";
import { mapScanEntry } from "@/features/scanner/mappers/scannerMapper";
import type { ApiError } from "@/shared/types/http";
import type {
  ScanEntry,
  ScanResultDomain,
} from "@/features/scanner/types/scanner";

export interface UseScanDetailResult {
  scan: ScanResultDomain | undefined;
  isLoading: boolean;
  isError: boolean;
  error: ApiError | null;
}

export function useScanDetail(
  id: number | string | undefined,
): UseScanDetailResult {
  const query = useQuery<ScanEntry, ApiError>({
    queryKey: ["scans", "detail", id],
    queryFn: () => scannerApi.getScan(id as number | string),
    enabled: id !== undefined,
  });

  return {
    scan: query.data ? mapScanEntry(query.data) : undefined,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error ?? null,
  };
}
