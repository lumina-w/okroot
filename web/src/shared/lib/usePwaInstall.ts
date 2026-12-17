import { useCallback, useEffect, useState } from "react";
import { isNativeApp } from "@/shared/lib/platform";

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export type InstallPromptResult = "accepted" | "dismissed" | "unavailable";

interface PwaInstallState {
  canInstall: boolean;
  isInstalled: boolean;
  isIosSafari: boolean;
  promptInstall: () => Promise<InstallPromptResult>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function notifyListeners(): void {
  listeners.forEach((listener) => listener());
}

function detectStandalone(): boolean {
  if (typeof window === "undefined") return false;
  if (isNativeApp()) return true;
  const matchStandalone = window.matchMedia?.("(display-mode: standalone)").matches ?? false;
  const iosStandalone =
    (window.navigator as typeof window.navigator & { standalone?: boolean }).standalone === true;
  return matchStandalone || iosStandalone;
}

function detectIosSafari(): boolean {
  if (typeof window === "undefined" || isNativeApp()) return false;
  return /iphone|ipad|ipod/i.test(window.navigator.userAgent);
}

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    notifyListeners();
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    notifyListeners();
  });
}

/** Tracks PWA installability (`beforeinstallprompt`) and triggers the browser prompt. */
export function usePwaInstall(): PwaInstallState {
  const [canInstall, setCanInstall] = useState(() => deferredPrompt !== null);
  const [isInstalled, setIsInstalled] = useState(() => detectStandalone());

  useEffect(() => {
    const sync = () => {
      setCanInstall(deferredPrompt !== null);
      setIsInstalled(detectStandalone());
    };
    listeners.add(sync);
    sync();
    return () => {
      listeners.delete(sync);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<InstallPromptResult> => {
    if (!deferredPrompt) return "unavailable";
    const promptEvent = deferredPrompt;
    deferredPrompt = null;
    setCanInstall(false);

    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    if (outcome === "accepted") {
      setIsInstalled(true);
    }
    return outcome;
  }, []);

  return {
    canInstall,
    isInstalled,
    isIosSafari: detectIosSafari(),
    promptInstall,
  };
}
