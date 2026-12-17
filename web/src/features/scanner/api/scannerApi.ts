import { request, apiRoutes, unwrapData } from "@/shared/api";
import type {
  AnalyzeRequest,
  AnalyzeResponse,
  ScanEntry,
  ScanHistoryResponse,
} from "@/features/scanner/types/scanner";

interface PaginatedScans {
  count?: number;
  next?: string | null;
  previous?: string | null;
  results?: ScanEntry[];
}

export const scannerApi = {
  analyze(req: AnalyzeRequest): Promise<AnalyzeResponse> {
    return request<AnalyzeResponse>(apiRoutes.scanner.analyze, {
      method: "POST",
      body: req,
    });
  },

  /** Persisted scan history (paginated DRF, envelope-tolerant). */
  listScans(page?: number): Promise<ScanHistoryResponse> {
    const qs = page ? `?page=${page}` : "";
    return request<unknown>(`${apiRoutes.scanner.history}${qs}`, {
      method: "GET",
    }).then((r) => {
      const c = unwrapData<PaginatedScans>(r);
      return {
        count: c.count ?? 0,
        next: c.next ?? null,
        previous: c.previous ?? null,
        results: Array.isArray(c.results) ? c.results : [],
      };
    });
  },

  deleteScan(id: number | string): Promise<void> {
    return request<void>(apiRoutes.scanner.historyDetail(id), {
      method: "DELETE",
    });
  },

  /** Single persisted scan (envelope-tolerant, same shape as listScans results). */
  getScan(id: number | string): Promise<ScanEntry> {
    return request<unknown>(apiRoutes.scanner.historyDetail(id), {
      method: "GET",
    }).then((r) => unwrapData<ScanEntry>(r));
  },
};
