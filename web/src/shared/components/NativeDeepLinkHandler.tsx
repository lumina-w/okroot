import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { App as CapacitorApp } from "@capacitor/app";
import { isNativeApp } from "@/shared/lib/platform";

/** Hosts whose links open inside the native app (Universal Links / App Links). */
const APP_LINK_HOSTS = new Set(["app.okroot.co", "stg.okroot.co"]);

/**
 * Routes Universal Links / App Links (email confirmation, password reset, any
 * app.okroot.co link) to the matching in-app screen. Renders nothing and does
 * nothing on the web. Links to other hosts are ignored.
 */
export function NativeDeepLinkHandler() {
  const navigate = useNavigate();

  useEffect(() => {
    if (!isNativeApp()) return;
    const listener = CapacitorApp.addListener("appUrlOpen", ({ url }) => {
      let parsed: URL;
      try {
        parsed = new URL(url);
      } catch {
        return;
      }
      if (parsed.protocol !== "https:" || !APP_LINK_HOSTS.has(parsed.host))
        return;
      navigate(`${parsed.pathname}${parsed.search}${parsed.hash}`);
    });
    return () => {
      void listener.then((handle) => handle.remove());
    };
  }, [navigate]);

  return null;
}
