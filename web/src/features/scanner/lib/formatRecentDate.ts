function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** "Hoy · 8:12", "Ayer · 18:40" or "12 sep · 11:05". */
export function formatRecentDate(iso?: string, now = new Date()): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const time = new Intl.DateTimeFormat("es-CO", {
    hour: "numeric",
    minute: "2-digit",
    hour12: false,
  }).format(date);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  let day: string;
  if (sameDay(date, now)) day = "Hoy";
  else if (sameDay(date, yesterday)) day = "Ayer";
  else
    day = new Intl.DateTimeFormat("es-CO", {
      day: "numeric",
      month: "short",
    })
      .format(date)
      .replace(".", "");
  return `${day} · ${time}`;
}
