import { useEffect, useRef, useState } from "react";

import { MainLayout } from "@/shared/layout/MainLayout";
import { Header } from "@/shared/ui";
import { UpgradePrompt } from "@/shared/components/UpgradePrompt";
import { useAuthStore } from "@/features/auth/stores/auth";
import { useScanner } from "@/features/scanner/hooks/useScanner";
import { useScanQuota } from "@/shared/hooks/useScanQuota";
import { isApiError } from "@/shared/api";
import { isMonthlyQuotaError } from "@/features/scanner/lib/scanLimits";
import { usePageTitle } from "@/shared/lib/usePageTitle";
import { ScannerEmptyState } from "@/features/scanner/components/ScannerEmptyState";
import { ScannerLoadingState } from "@/features/scanner/components/ScannerLoadingState";
import { ScannerErrorAlert } from "@/features/scanner/components/ScannerErrorAlert";
import { ScanResultCard } from "@/features/scanner/components/ScanResultCard";
import { RecentScans } from "@/features/scanner/components/RecentScans";
import { AvoidFoodsBanner } from "@/features/scanner/components/AvoidFoodsBanner";
import { useScanHistory } from "@/features/scanner/hooks/useScanHistory";

function errorMessage(err: unknown): string {
  if (isApiError(err)) {
    if (isMonthlyQuotaError(err))
      return "Alcanzaste el límite mensual de escaneos del plan Free. Se renueva a fin de mes.";
    if (err.status === 429)
      return "Hiciste muchos escaneos seguidos. Intenta de nuevo en un rato.";
    if (err.status === 400) return `Imagen inválida: ${err.message}`;
    if (err.status === 401)
      return "Tu sesión expiró. Inicia sesión nuevamente.";
    if (err.status === 503)
      return "Servicio no disponible. Intenta en un rato.";
    return err.message;
  }
  return "Error inesperado al analizar la imagen.";
}

export default function ScannerPage() {
  usePageTitle("Escáner");
  const user = useAuthStore((s) => s.user);
  const { analyze, result, isPending, error, reset } = useScanner();
  const { scans: recentScans } = useScanHistory();
  const { isPro, scanLimit, scansUsed, scansRemaining } = useScanQuota();

  const cameraRef = useRef<HTMLInputElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);
  const [showUpgrade, setShowUpgrade] = useState(false);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  // Free plan hit the monthly cap → nudge to Pro.
  useEffect(() => {
    if (!isPro && isMonthlyQuotaError(error)) setShowUpgrade(true);
  }, [error, isPro]);

  const atFreeLimit = !isPro && scansRemaining <= 0;

  const conditionNames = [
    user?.isCeliaca && "Celiaquía",
    user?.isDiabetica && "Diabetes",
    user?.isLactosa && "Intolerancia a la lactosa",
  ].filter(Boolean);
  const greeting = `Hola, ${user?.name ?? "Ana"}`;
  const todayFormatted = new Intl.DateTimeFormat("es-CO", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());
  const todayLabel =
    todayFormatted.charAt(0).toUpperCase() + todayFormatted.slice(1);

  const openCamera = () => {
    setClientError(null);
    cameraRef.current?.click();
  };

  const openUpload = () => {
    setClientError(null);
    uploadRef.current?.click();
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setClientError(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(file));
    try {
      await analyze(file);
    } catch {
      // surfaced via `error`
    }
  };

  const onRescan = () => {
    reset();
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    setClientError(null);
  };

  const displayError = clientError ?? (error ? errorMessage(error) : null);

  return (
    <MainLayout>
      <Header
        greeting={greeting}
        eyebrow={todayLabel}
        secondaryEyebrow={
          conditionNames.length > 0 ? conditionNames.join(" + ") : undefined
        }
        subtitle={
          <p className="m-0 font-body text-body-sm text-fg-muted">
            Escanea etiquetas y registra tus comidas hoy para comer sin
            adivinar.
          </p>
        }
        title="¿Puedo comer esto?"
      />

      <div className="flex flex-col gap-5 px-5 pt-5">
        {/* Camera capture (rear camera on mobile) */}
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          onChange={onFile}
          aria-label="Tomar foto de la etiqueta"
        />
        {/* Upload from device — restricted to allowed image types */}
        <input
          ref={uploadRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={onFile}
          aria-label="Subir imagen de la etiqueta"
        />

        {!result && !isPending && (
          <ScannerEmptyState
            atFreeLimit={atFreeLimit}
            onOpenCamera={openCamera}
            onOpenUpload={openUpload}
            onUpgrade={() => setShowUpgrade(true)}
            quota={{ isPro, used: scansUsed, limit: scanLimit }}
          />
        )}

        {!result && !isPending && (
          <AvoidFoodsBanner isPro={isPro} scans={recentScans} />
        )}

        {!result && !isPending && <RecentScans scans={recentScans} />}

        {isPending && <ScannerLoadingState />}

        {previewUrl && !isPending && (
          <img
            src={previewUrl}
            alt="Vista previa de la etiqueta"
            className="max-h-60 rounded-control border border-border bg-surface object-contain"
          />
        )}

        {displayError && <ScannerErrorAlert message={displayError} />}

        {result && (
          <ScanResultCard
            result={result}
            onRescan={onRescan}
            conditions={{
              celiac: user?.isCeliaca,
              diabetes: user?.isDiabetica,
              lactose: user?.isLactosa,
            }}
          />
        )}
      </div>

      <UpgradePrompt open={showUpgrade} onClose={() => setShowUpgrade(false)} />
    </MainLayout>
  );
}
