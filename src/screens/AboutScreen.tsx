import { BackLink, Collapse, PageHead } from "../components/Bits";

const SECTIONS: { title: string; lines: string[] }[] = [
  {
    title: "The game",
    lines: [
      "CUNIVERSE 2 is a corporate life and business simulation set in Lekota.",
      "You start with a character, a small wallet and the phone. Time moves at six times normal speed and stops while you read.",
      "Advance time, go to places, work, meet people, eat and sleep. Your choices move money, skills and relationships.",
      "Press Alt+1 to Alt+5 to open the bottom tabs. The first Tab key reaches Skip to content.",
      "Press ? for the keyboard help sheet. Press Ctrl+K, or / when not typing, to search and jump to any screen.",
    ],
  },
  {
    title: "Energy and food",
    lines: [
      "Energy and food are the two body bars. Energy falls with work and travel. Food falls with time, work and travel.",
      "A full food bar lasts about one day and a quarter of the next day. Eat meals to fill it again.",
      "You can eat only at home, at a restaurant or in a hotel. Open the place to see the menu or the kitchen.",
      "At home you cook from shop ingredients. The shopping list shows the shop, the price and the stock for the meal you pick.",
      "A restaurant or a hotel sells meals from a menu with fixed prices.",
      "Food adds a small amount of energy, about 4 to 6%. If the food bar is empty or energy is low, work tasks score worse.",
    ],
  },
  {
    title: "Sleep",
    lines: [
      "Sleep only works at home or in a hotel. Go into the building to use it.",
      "Home sleep is free. Set one to five hours. It restores energy and water, and uses a little food.",
      "A hotel room costs ₦15,000. Hotel sleep runs up to eight hours and can fill the energy bar to 100%.",
      "Sleep also uses a little food. Eat after a long sleep.",
    ],
  },
  {
    title: "Collapse",
    lines: [
      "Energy falls faster now. A player who never rests collapses after about three game days.",
      "If the energy bar reaches zero, the player collapses.",
      "One day passes and the player wakes in Meridian General Hospital. The hospital bill is ₦120,000.",
      "The employer pays half as welfare and relief. The other half comes from the wallet now, or from the next salary if the wallet cannot cover it.",
      "No employer means no relief, and the unpaid part becomes a hospital debt.",
      "The workplace gives two to four days of sick leave. Work tasks wait until the player returns.",
    ],
  },
  {
    title: "Travel",
    lines: [
      "Same district trips take about 15 minutes. Districts that share a border are about 40 minutes apart. Districts that do not share a border are about 70 minutes apart.",
      "Transport costs money. A car halves the fare. Rain adds time and cost. Travel drains energy and food.",
    ],
  },
  {
    title: "Money",
    lines: [
      "Every balance is a ledger. Personal money and company money stay separate.",
      "Net worth is cash plus assets minus active loans. Salary is paid on the 25th of the month.",
      "Use the Bank app to transfer money, send money to a person, or apply for a loan. The bank checks salary, rent and other loans before it decides.",
    ],
  },
  {
    title: "Career",
    lines: [
      "Open LinkedWork, apply for a vacancy, pass the interview, then accept the offer.",
      "Your answers and attributes decide the interview result and the offer. Negotiation can raise the salary.",
      "Work tasks arrive when you are at your workplace. Each task has a difficulty. Choose careful, fast, delegate or escalate.",
      "A performance review comes after 30 days, or when you ask for one. CEO is a role, not ownership.",
    ],
  },
  {
    title: "People and messages",
    lines: [
      "People have trust, respect, loyalty, affection, fear, rivalry and influence. These numbers change with your words and actions.",
      "Ask for a number before you can message someone. A stranger, an acquaintance, a familiar person and a close contact answer you in different ways.",
      "When you and a person agree on a next step, a button appears. Tap it to do the action at once. The game charges the real price and logs a receipt.",
      "People notice money you send them and know what it was for. Small words move trust a little. Promises kept, broken, gifts, threats and betrayals move it more.",
    ],
  },
  {
    title: "The phone",
    lines: [
      "The phone has apps for messages, mail, jobs, banking, bills, property, trading, sports, weather, training and the city feed.",
      "Mail replies use AI to make short preset answers. Tap Reply, then tap the answer you want.",
      "The calendar shows events. Bills come due and cost money when they are late.",
    ],
  },
  {
    title: "The city",
    lines: [
      "Lekota has nine districts. Each district has its own places and opening hours.",
      "A place shows its hours and its services. Some places charge a fee.",
      "The city feed and NewsWire carry city news and the yearly storyline.",
    ],
  },
  {
    title: "Romance and intimacy",
    lines: [
      "Proposals open after three game months. You can still ask a friend out before that.",
      "A ring costs money. The wedding is free. Marriage carries a 50:50 prenup signed during courtship.",
      "Intimacy is flexible: about twice a week, sometimes up to four times in seven game days, and never more than twice in one day.",
      "Affection grows through consistent days, not one grand gesture. Affection under 65 keeps a woman off your romance chart.",
      "Divorce needs trust and affection at rock bottom, about 20. If she still loves you, your first request only hurts her and she asks you to think again.",
    ],
  },
  {
    title: "Wedding and honeymoon",
    lines: [
      "Plan the venue, day, outfit, vows and up to six guests. RSVPs show on the plan.",
      "The wedding day writes a short story with reactions from guests.",
      "A honeymoon is optional. Book a trip after the wedding. It writes a story with reactions from old friends.",
      "The honeymoon story stays on the Life page, hidden until you open it.",
    ],
  },
  {
    title: "Divorce and property",
    lines: [
      "If the marriage ends, she takes half your shared cash, half your company shares and half the value of your property.",
      "A property buyout pays her half back so you own the asset fully again.",
      "A remarriage waits 14 game days after the divorce.",
      "A closure talk after the divorce moves trust and affection a little.",
    ],
  },
  {
    title: "Live file update",
    lines: [
      "The Lekota briefing shows your day, status and closest ties as a live file update.",
      "It opens after a new profile is made and can be read again from Profile.",
    ],
  },
  {
    title: "Your save",
    lines: [
      "The save lives on the server and is tied to this device key, called the recovery code in Profile. Keep the code safe or download a recovery file. The file holds the code only and opens the live save.",
      "Start a new game from the Profile tab. The old save and all its data are deleted forever from the server before the new game begins.",
      "AI chat uses a main model and backup models. Without an API key the game uses scripted replies.",
    ],
  },
];

export default function AboutScreen() {
  return (
    <div className="page">
      <BackLink to="/more">More</BackLink>
      <PageHead title="About game" />
      {SECTIONS.map((s) => (
        <Collapse key={s.title} title={s.title}>
          {s.lines.map((line) => (
            <p key={line} className="card-text">
              {line}
            </p>
          ))}
        </Collapse>
      ))}
    </div>
  );
}
