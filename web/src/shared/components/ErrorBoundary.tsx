import { Component, type ErrorInfo, type ReactNode } from "react";
import { RotateCcw } from "lucide-react";

import { Alert, Button } from "@/shared/ui";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
}

export class ErrorBoundary extends Component<Props, State> {
  override state: State = { hasError: false };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    // TODO: forward to Sentry once VITE_SENTRY_DSN is wired up.
    console.error("[ErrorBoundary]", error, info);
  }

  private handleReload = (): void => {
    window.location.reload();
  };

  override render(): ReactNode {
    if (!this.state.hasError) return this.props.children;
    if (this.props.fallback) return this.props.fallback;

    return (
      <div className="min-h-dvh bg-canvas flex items-center justify-center p-6">
        <div className="max-w-sm w-full flex flex-col gap-4">
          <Alert variant="destructive">
            Algo salió mal. Por favor, recarga la página.
          </Alert>
          <Button
            onClick={this.handleReload}
            className="w-full"
            icon={<RotateCcw size={18} strokeWidth={1.8} aria-hidden="true" />}
          >
            Recargar
          </Button>
        </div>
      </div>
    );
  }
}
