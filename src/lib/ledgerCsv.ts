import type { LedgerEntry } from "../types";

function cell(value: string | number): string {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Ledger rows as a CSV file. Spreadsheet apps open it as is. */
export function ledgerCsv(entries: LedgerEntry[]): string {
  const head = ["Date", "Account", "Type", "Description", "Reference", "Amount (NGN)", "Balance after (NGN)"];
  const lines = [head.join(",")];
  for (const entry of entries) {
    lines.push(
      [
        entry.timestamp,
        entry.account_label,
        entry.type,
        entry.description,
        entry.reference,
        entry.amount,
        entry.balance_after,
      ]
        .map(cell)
        .join(","),
    );
  }
  return `${lines.join("\r\n")}\r\n`;
}
