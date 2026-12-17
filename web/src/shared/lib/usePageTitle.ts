import { useEffect } from "react";

const BASE_TITLE = "OKroot · Lúmina W";

export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} · OKroot` : BASE_TITLE;
    return () => {
      document.title = BASE_TITLE;
    };
  }, [title]);
}
