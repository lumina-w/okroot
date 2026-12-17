import { cn } from "@/shared/lib/utils";

const LEGAL_LINKS = [
  { label: "Privacidad", href: "https://okroot.co/privacidad/" },
  { label: "Términos", href: "https://okroot.co/terminos/" },
  { label: "Habeas Data", href: "https://okroot.co/habeas-data/" },
] as const;

interface LegalLinksProps {
  className?: string;
}

/**
 * Reusable row of legal links (`Privacidad · Términos · Habeas Data`)
 * pointing to `https://okroot.co/<legal>/`, used in Login, Register, and Profile (App y cuenta).
 */
export function LegalLinks({ className }: LegalLinksProps) {
  return (
    <nav
      aria-label="Enlaces legales"
      className={cn(
        "flex flex-wrap items-center justify-center gap-x-2 gap-y-1 font-body text-label-md text-fg-subtle",
        className,
      )}
    >
      {LEGAL_LINKS.map((item, idx) => (
        <span key={item.href} className="inline-flex items-center gap-2">
          {idx > 0 && (
            <span aria-hidden="true" className="text-border-strong">
              ·
            </span>
          )}
          <a
            href={item.href}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded font-medium text-fg-muted transition-colors duration-150 hover:text-action focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            {item.label}
          </a>
        </span>
      ))}
    </nav>
  );
}
