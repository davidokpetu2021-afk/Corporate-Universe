// Booking, meeting and contract detection for chat actions. Kept free of the
// database so scripts can reuse the same rule.
export type RecordKind = "booking" | "meeting" | "contract";

/** A booking, a meeting or a contract in an action becomes a real calendar entry. */
export function detectRecordKind(rawType: unknown, rawLabel: unknown): RecordKind | null {
  const text = `${String(rawType ?? "").replace(/_/g, " ")} ${String(rawLabel ?? "")}`.toLowerCase();
  if (/\b(contract|lease agreement|tenancy agreement|service agreement|sign (?:a |the )?(?:deal|agreement|papers?|contract))\b/.test(text)) {
    return "contract";
  }
  if (/\b(meeting|conference|board meeting|schedule (?:a )?(?:call|meeting)|call with)\b/.test(text)) return "meeting";
  if (/\b(book|booking|reserve|reservation|spa|massage|facial|salon|session|appointment|viewing|consultation|table for|slot|treatment)\b/.test(text)) {
    return "booking";
  }
  return null;
}
