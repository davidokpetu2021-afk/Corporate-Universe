import { useState } from "react";
import { useGame, useGameState } from "../state/GameContext";
import { shortDate } from "../lib/format";

const PATH_NOTES: Record<string, string> = {
  graduate:
    "Your start is graduate / job seeker. You have no role yet, ₦45,000 in savings and a LinkedWork profile. Your first goal is a corporate role in Lekota. Every interview counts, and rent will not wait for you.",
  employed:
    "Your start is employed junior professional. You are a Junior Officer at Meridian Capital Bank with a salary, rent and a probation review ahead. Keep your performance up, and the bank will keep you.",
  founder:
    "Your start is small-business founder. You have a registered company, one employee and a thin runway. Win a first client contract and reach positive cash flow before the money runs out.",
};

/**
 * The two-page intake report that explains Lekota before Day 1: the city,
 * the player's file and the people already connected to the player.
 * It opens after a new profile is made and can be read again from Profile.
 */
export default function LekotaBriefing({ onClose }: { onClose: () => void }) {
  const state = useGameState();
  const { config } = useGame();
  const [page, setPage] = useState(0);
  const c = state.character;
  const background = config?.backgrounds.find((b) => b.id === c.background)?.name ?? c.background;
  const personality = config?.personalities.find((p) => p.id === c.personality)?.name ?? c.personality;
  const path = config?.startPaths.find((p) => p.id === c.start_path)?.name ?? c.start_path;
  const fullName = `${c.first_name} ${c.surname}`.trim();
  const pathNote =
    PATH_NOTES[c.start_path] ??
    `Your opening path is ${path}. It sets your first money, your first duties and your first goal in the city.`;
  const liveTies = [...state.relationships]
    .filter((r) => !r.deceased && !["mother", "father", "sibling", "son", "daughter"].includes(r.kind))
    .sort((a, b) => Number(b.affection) - Number(a.affection))
    .slice(0, 5);
  const spouseName = state.family?.spouse?.name ?? state.romance?.spouse?.name ?? null;
  const fianceName = state.romance?.fiance?.name ?? null;
  const statusLine = spouseName ? `Married to ${spouseName}` : fianceName ? `Engaged to ${fianceName}` : "Single";

  const close = () => {
    try {
      window.sessionStorage.removeItem("cuniverse.show-briefing");
      window.localStorage.setItem("cuniverse.briefing-seen", "1");
    } catch {
      // The brief still opens from Profile.
    }
    onClose();
  };

  return (
    <div
      className="sheet-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Lekota briefing before Day 1"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="sheet" style={{ maxWidth: 760, maxHeight: "88vh", gap: 14 }}>
        <div className="sheet-head">
          <span className="card-title">
            Before Day 1 · {page === 0 ? "Page 1 of 2" : "Page 2 of 2"}
          </span>
          <button type="button" className="btn btn-sm btn-ghost" onClick={close}>
            Close
          </button>
        </div>

        <div className="col" style={{ gap: 12, lineHeight: 1.55 }}>
          <span className="small muted">
            LEKOTA CIVIC RECORD OFFICE · INTAKE FILE · CONFIDENTIAL · PREPARED BEFORE DAY 1
          </span>

          {page === 0 ? (
            <>
              <h2 style={{ margin: 0, fontSize: 18 }}>The city and your file</h2>
              <p className="small" style={{ margin: 0 }}>
                <strong>Lekota, Aderia.</strong> A crowded city that runs on work, rent, credit and who you know.
                The business towers and banks sit in Swellview, the old markets and narrow streets in Barbados, the
                mall and lounges in Welluxe, and the planned estates in County side. Families live in the middle
                districts like Forest view, while the denser flats of Cullenia, Railway Quarters and Riverside
                hold the workers who keep the rest of the city moving. The civic offices, courts and registry are
                at Civic Square in Zion. Inflation is at 14.2%. Lenders are tightening credit and jobs are scarce,
                so every rung up the ladder is contested.
              </p>
              <p className="small" style={{ margin: 0 }}>
                Three names shape the working week: <strong>Meridian Capital Bank</strong>, where new officers start
                on probation; <strong>Halcyon Energy</strong>, whose results look strong but whose debt worries the
                board; and <strong>Adunni Retail Group</strong>, the retail engine on which small suppliers depend.
                The city registry at Civic Square approves company papers and licences. The business news feed
                and the LinkedWork career board are already posting openings. It is a normal working month in
                Lekota; the only new thing in it is you.
              </p>
              <hr className="hr" />
              <span className="section-label">Your file</span>
              <div className="col" style={{ gap: 4 }}>
                <span style={{ fontWeight: 650, fontSize: 15 }}>{fullName}</span>
                <span className="small muted">
                  Age {c.age} · {background} · {personality} · {path}
                </span>
              </div>
              <p className="small" style={{ margin: 0 }}>
                You come to this point with the history your background gives you: {background}. Your temperament
                is recorded as {personality}. Your opening path is {path}. You start as a single adult in a free
                flat at <strong>Ogene Villa, Palm Heights</strong>, in the Forest view district. Your wallet and
                bank account are open, with an opening balance set by your starting path. You begin with no spouse
                and no children. Kemi, Bisi and Yetunde are close friends; the rest of the city is a list of
                names and first impressions until you meet them.
              </p>
              <p className="small" style={{ margin: 0 }}>
                <strong>Your path.</strong> {pathNote}
              </p>
              <div className="col" style={{ gap: 4, background: "var(--panel, rgba(255,255,255,0.04))", padding: 8, borderRadius: 8 }}>
                <span className="section-label">Live file update · Day {state.save.day} · {shortDate(state.save.now)}</span>
                <span className="small"><strong>Now:</strong> {statusLine}.</span>
                <span className="small muted">
                  Closest ties:{" "}
                  {liveTies.length
                    ? liveTies
                        .map((r) => `${String(r.name).split(" ")[0]} (${r.kind}, affection ${Math.round(Number(r.affection))})`)
                        .join(" · ")
                    : "no close ties yet"}
                  .
                </span>
              </div>
              <p className="small" style={{ margin: 0 }}>
                <strong>How Lekota reads you.</strong> Each person keeps a private record of you: trust, respect,
                loyalty, affection, fear, rivalry and influence. Trust opens doors and lets people take a risk on
                you. Respect follows how you carry yourself and do your work. Loyalty is earned through time.
                Affection is the warm, personal bar, and it moves through small, steady days more than through
                money or one grand gesture. Fear and rivalry make people slow to help or quick to block you.
                Influence decides how far a person's word carries when they speak about you. Your first
                impressions were seeded before Day 1 by your background and attributes, so some people already
                trust you more than others.
              </p>
              <p className="small" style={{ margin: 0 }}>
                <strong>The old ties.</strong> Only three women have a real romantic history with you: Kemi
                Okonkwo, Bisi Adekunle and Yetunde Salami. No other claim of an old affair is on record. Once
                the first three game months pass, you may propose, or a close friend may raise marriage herself.
                Romance is not a race in this city: a newcomer starts far down the road, and affection under 65
                keeps a woman off your romance chart. Love grows through consistent days, not through a single
                expensive night.
              </p>
            </>
          ) : (
            <>
              <h2 style={{ margin: 0, fontSize: 18 }}>The people around you</h2>
              <p className="small" style={{ margin: 0 }}>
                <strong>Kemi Okonkwo, 24, teacher at Unity Community Primary.</strong> She lives in Ogene Villa,
                the same building as your flat. She has seen every job rejection and every small win up close.
                She is steady and warm, notices when you pretend to be fine, and remembers promises made at
                dinner long after others forget. Of the three old friends she wants marriage most. She will
                push gently when the time comes, and she can be hurt when you go quiet or choose someone else.
                Her trust in you starts high; her patience is deep, but not endless.
              </p>
              <p className="small" style={{ margin: 0 }}>
                <strong>Bisi Adekunle, 27, freelance designer.</strong> Bisi grew up on your street. She is
                loyal, blunt and funny when things get heavy; she is always short on rent but never short on
                stories. She lives in Railway Quarters and knows the cheap food spots, the neighbourhood gossip
                and who needs help. She is in less of a hurry for marriage than Kemi, and she will say so.
                Her warmth is real, but she tests people before she trusts them with her future.
              </p>
              <p className="small" style={{ margin: 0 }}>
                <strong>Yetunde Salami, 30, relationship counsellor.</strong> A friend from school days who now
                works at a small practice in Crown District. She is calm, sharp and kind, and refuses to cheer
                for bad behaviour. She reads fights, silence and broken promises for a living, so she notices
                them at home too. She gives practical advice about marriage and rebuilding trust, and she will
                not let you lie to yourself about your own conduct.
              </p>
              <p className="small" style={{ margin: 0 }}>
                <strong>The wider circle.</strong> Dapo Balogun, 29, cuts hair at a chair in Meridian Galleria and
                spends his evenings in the lounges. He treats chasing women like a sport and will happily coach
                you, whether or not his advice is wise. Amara Nwachukwu, 28, runs her own small events company
                from Palm Grove Plaza and knows every venue, caterer and bouncer in town. Nnamdi Eze, 26, plays
                football outside the city and lives on his phone; he keeps the group chat alive from the road.
                These three are old friends, not romance candidates. Your other contacts are shop staff, office
                people and civil servants, and most of them start as strangers.
              </p>
              <p className="small" style={{ margin: 0 }}>
                <strong>Women you will meet outside the circle.</strong> Tosin Alade, 27, is a hair stylist who
                walks Cedar Green Park after work. She keeps her arrangements to herself and warms up slowly;
                she will not be rushed by money or a fast line. Ngozi Balogun, 40, places managers across the
                city from Summit Centre and charges for access; she is in a relationship with Femi Balogun, but
                the tie is shaky. Adaeze Nwosu is a senior officer at Meridian Capital Bank, married to Chinedu
                Nwosu but separated from him; she is lonely and careful. Some other women are firmly engaged or
                married and will not cross that line at all. For a woman who is attached but open to leaving,
                the bar is high: she needs deep trust, real affection and time before she chooses you, and a
                woman who likes her privacy needs even more of it.
              </p>
              <p className="small" style={{ margin: 0 }}>
                <strong>Places that matter.</strong> Hope Harbour Children's Home in Railway Quarters is the
                city's registered adoption office. Its process is slow and legal: checks, a social worker, a
                home inspection, a wait of six to eighteen months and a court decision that can refuse. A child
                who is not yet legally yours can be returned only by stopping the case, and stopping it carries
                a heavy fine. The Ivory Lounge in the mall is business only: the women there work for a fee and
                do not take love talk. The registry, the bank, the clinics and the gym all keep their own
                records, and people will remember how you treat them in each of those rooms. Marriage in
                Lekota carries a 50:50 prenup signed during courtship; if the marriage breaks down completely,
                the assets are split down the middle, including company shares and property.
              </p>
              <p className="small" style={{ margin: 0 }}>
                <strong>End of report.</strong> That is the city as it stood before Day 1: the debts, the
                alliances, the old friends who know your worst days, and the people who have not met you yet.
                Day 1 starts now.
              </p>
            </>
          )}
        </div>

        <div className="row between" style={{ gap: 8 }}>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={page === 0}
            onClick={() => setPage(0)}
          >
            Back
          </button>
          {page === 0 ? (
            <button type="button" className="btn btn-accent" onClick={() => setPage(1)}>
              Next page
            </button>
          ) : (
            <button type="button" className="btn btn-accent" onClick={close}>
              Start Day 1
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
