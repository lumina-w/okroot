import { AppHeader } from "@/shared/components/AppHeader";
import { ProBanner } from "@/shared/components/ProBanner";
import { SyncStatusBadge } from "@/shared/components/SyncStatusBadge";

interface MainLayoutProps {
  children: React.ReactNode;
}

export function MainLayout({ children }: MainLayoutProps) {
  return (
    <div className="screen min-h-dvh pb-[120px] relative">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 bg-surface px-4 py-2 rounded-control font-body text-body-sm text-accent focus-visible:ring-2 focus-visible:ring-focus"
      >
        Ir al contenido principal
      </a>
      <AppHeader />
      <SyncStatusBadge />
      <ProBanner />
      <main id="main-content" tabIndex={-1}>
        {children}
      </main>
    </div>
  );
}
