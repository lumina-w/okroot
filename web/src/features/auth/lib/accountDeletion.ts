/** Router state the login screen reads right after a deletion request. */
export interface DeletionNoticeState {
  deletionScheduledFor: string;
}

export function formatDeletionDate(date: Date): string {
  return date.toLocaleDateString("es-CO", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
