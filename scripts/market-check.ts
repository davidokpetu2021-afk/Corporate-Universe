import { marketPrices } from "../server/domain";

const now = new Date().toISOString();
const quotes = marketPrices(now);
if (!Array.isArray(quotes) || quotes.length === 0) {
  throw new Error("marketPrices returned no quotes");
}
for (const q of quotes) {
  if (!(q.price > 0)) throw new Error(`${q.ticker} has a non-positive price`);
  if (!Number.isFinite(q.changePct)) throw new Error(`${q.ticker} has a non-finite change percent`);
  if (!Array.isArray(q.history) || q.history.length !== 7) throw new Error(`${q.ticker} history is not 7 days`);
}
console.log(`Market check passed: ${quotes.length} quotes.`);