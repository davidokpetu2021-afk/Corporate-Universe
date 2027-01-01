import { useState } from "react";
import { Link } from "react-router-dom";
import { useGame, useGameState } from "../../../state/GameContext";
import { Avatar, Banner, Card, CopyButton, Empty } from "../../../components/Bits";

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
        <div key={r.npc_id} className="wa-contact">
          <Link to={`/phone/messages/${r.npc_id}`} className="wa-contact-main">
            <Avatar name={r.name} npcId={r.npc_id} />
            <div className="grow col">
              <span style={{ fontWeight: 650, fontSize: 13.5 }}>{r.name}</span>
              <span className="small muted truncate">
                {r.role}
                {r.company_name ? ` · ${r.company_name}` : ""}
              </span>
              <span className="copy-value small" style={{ color: "var(--muted-2)" }}>
                {r.phone ? (
                  <>
                    <span className="mono">{`${r.phone.slice(0, 4)} ${r.phone.slice(4)}`}</span>
                    <CopyButton value={r.phone} label="phone number" />
                  </>
                ) : (
                  <span className="muted">no number</span>
                )}
              </span>
              {r.account_number ? (
                <span className="copy-value small" style={{ color: "var(--muted-2)" }}>
                  <span className="mono">Acct {r.account_number}</span>
                  <CopyButton value={r.account_number} label="account number" />
                </span>
              ) : null}
            </div>
          </Link>
          <span className={`pill ${r.online ? "good" : ""}`}>{r.online ? "Online" : "Offline"}</span>
        </div>
      ))}
    </div>
  );
}
