import { useState } from "react";
import { Link } from "react-router-dom";
import { useGame, useGameState } from "../../../state/GameContext";
import { Avatar, Banner, Card, Empty } from "../../../components/Bits";

export function ContactsApp() {
  const state = useGameState();
  const { addContact, busy, error } = useGame();
  const [number, setNumber] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const contacts = state.relationships
    .filter((r) => r.is_contact)
    .sort((a, b) => a.name.localeCompare(b.name));

  const add = async () => {
    if (number.replace(/\D/g, "").length !== 8 || busy) return;
    const message = await addContact(number);
    if (message) {
      setNotice(message);
      setNumber("");
    }
  };

  return (
    <div className="col" style={{ gap: 8 }}>
      <Card className="wa-add">
        <span className="section-label">Add new contact</span>
        <div className="row" style={{ gap: 8 }}>
          <input
            value={number}
            onChange={(e) => setNumber(e.target.value)}
            placeholder="8123 4567"
            inputMode="numeric"
            maxLength={9}
            aria-label="Phone number"
          />
          <button
            className="btn btn-sm btn-accent"
            disabled={busy !== null || number.replace(/\D/g, "").length !== 8}
            onClick={() => void add()}
          >
            {busy === "contact" ? "…" : "Add"}
          </button>
        </div>
        {notice ? <Banner tone="good">{notice}</Banner> : null}
        {error ? <Banner tone="bad">{error}</Banner> : null}
      </Card>

      <div className="row between">
        <span className="section-label">Contacts</span>
        <span className="pill">{contacts.length}</span>
      </div>
      {contacts.length === 0 ? <Empty>No numbers yet. Talk to someone in the World tab first.</Empty> : null}
      {contacts.map((r) => (
        <Link key={r.npc_id} to={`/phone/messages/${r.npc_id}`} className="wa-contact">
          <Avatar name={r.name} />
          <div className="grow col">
            <span style={{ fontWeight: 650, fontSize: 13.5 }}>{r.name}</span>
            <span className="small muted truncate">
              {r.role}
              {r.company_name ? ` · ${r.company_name}` : ""}
            </span>
            <span className="small mono" style={{ color: "var(--muted-2)" }}>
              {r.phone ? `${r.phone.slice(0, 4)} ${r.phone.slice(4)}` : "no number"}
              {r.account_number ? ` · Acct ${r.account_number}` : ""}
            </span>
          </div>
          <span className={`pill ${r.online ? "good" : ""}`}>{r.online ? "Online" : "Offline"}</span>
        </Link>
      ))}
    </div>
  );
}
