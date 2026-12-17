import {
  getAlertColor,
  type SkinAlert,
} from "@/features/insights/types/insights";

interface AlertBannerProps {
  alerts: string[];
  skinAlert?: SkinAlert | null;
}

type Tone = { bg: string; fg: string };

const TONES: Record<ReturnType<typeof getAlertColor>, Tone> = {
  red: { bg: "bg-danger-subtle", fg: "text-danger" },
  yellow: { bg: "bg-warning-subtle", fg: "text-warning" },
  orange: { bg: "bg-warning-subtle", fg: "text-warning" },
  blue: { bg: "bg-accent-subtle", fg: "text-accent" },
};

function Mark({ tone }: { tone: Tone }) {
  return (
    <span
      aria-hidden="true"
      className={`grid h-7 w-7 shrink-0 place-items-center rounded-full bg-surface font-body text-body-sm font-extrabold ${tone.fg}`}
    >
      !
    </span>
  );
}

export function AlertBanner({ alerts, skinAlert }: AlertBannerProps) {
  if (alerts.length === 0 && !skinAlert) return null;

  return (
    <ul
      className="m-0 flex list-none flex-col gap-2 p-0"
      role="region"
      aria-label="Alertas semanales"
    >
      {alerts.map((alert, i) => {
        const tone = TONES[getAlertColor(alert)];
        return (
          <li
            key={`${i}-${alert}`}
            role="alert"
            className={`flex items-start gap-3 rounded-control px-4 py-3.5 ${tone.bg}`}
          >
            <Mark tone={tone} />
            <p className="m-0 font-body text-body-sm text-fg-soft">{alert}</p>
          </li>
        );
      })}
      {skinAlert && (
        <li
          role="alert"
          className={`flex items-start gap-3 rounded-control px-4 py-3.5 ${TONES.yellow.bg}`}
        >
          <Mark tone={TONES.yellow} />
          <div className="flex flex-col gap-1">
            <p className="m-0 font-body text-body-sm font-medium text-fg-soft">
              {skinAlert.message}
            </p>
            {skinAlert.topFoods.length > 0 && (
              <p className="m-0 font-body text-label-md text-fg-muted">
                Alimentos frecuentes esos {skinAlert.daysCount} día
                {skinAlert.daysCount === 1 ? "" : "s"}:{" "}
                {skinAlert.topFoods.join(", ")}
              </p>
            )}
          </div>
        </li>
      )}
    </ul>
  );
}
