import { request, apiRoutes, unwrapData } from "@/shared/api";
import type {
  AvoidFoodsCounts,
  AvoidFoodsResponse,
  AvoidVerdict,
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

function toPage(body: PaginatedScans): ScanHistoryResponse {
  return {
    count: body.count ?? 0,
    next: body.next ?? null,
    previous: body.previous ?? null,
    results: Array.isArray(body.results) ? body.results : [],
  };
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
    }).then((r) => toPage(unwrapData<PaginatedScans>(r)));
  },

  /** Scans to avoid, filtered by the server (Pro only). */
  listAvoidFoods({
    verdict,
    search,
    page,
  }: {
    verdict?: AvoidVerdict;
    search?: string;
    page: number;
  }): Promise<AvoidFoodsResponse> {
    const params = new URLSearchParams({ page: String(page) });
    if (verdict) params.set("verdict", verdict);
    if (search) params.set("search", search);
    return request<unknown>(`${apiRoutes.scanner.avoid}?${params}`, {
      method: "GET",
    }).then((r) => {
      const body = unwrapData<
        PaginatedScans & { counts?: Partial<AvoidFoodsCounts> }
      >(r);
      return {
        ...toPage(body),
        counts: {
          all: body.counts?.all ?? 0,
          no: body.counts?.no ?? 0,
          caution: body.counts?.caution ?? 0,
        },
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
