import { useCallback, useEffect, useState } from "react";
import { useGame, useGameState } from "../../../state/GameContext";
import { Banner, Card, Empty, Meter } from "../../../components/Bits";
import { api } from "../../../lib/api";
import { naira } from "../../../lib/format";
import type { MealOption } from "../../../types";

export function FoodApp() {
  const state = useGameState();
  const { refresh } = useGame();
  const [menu, setMenu] = useState<{ deliveryFee: number; meals: MealOption[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [ordering, setOrdering] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.deliveryMeals();
      setMenu({ deliveryFee: data.deliveryFee, meals: data.meals });
      setError(null);
    } catch (e) {
      setMenu(null);
      setError(e instanceof Error ? e.message : "The menu did not load.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const order = async (mealId: string) => {
    if (ordering) return;
    setNotice(null);
    setError(null);
    setOrdering(mealId);
    try {
      const result = await api.orderMeal(mealId, true);
      setNotice(result.message);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The order did not go through.");
    } finally {
      setOrdering(null);
    }
  };

  const fee = menu?.deliveryFee ?? 0;
  const wallet = state.accounts.find((a) => a.kind === "personal")?.balance ?? 0;

  return (
    <div className="col" style={{ gap: 10 }}>
      <Card className="accent">
        <span className="section-label">Food delivery</span>
        <span style={{ fontWeight: 650, fontSize: 14 }}>City restaurants, to your door</span>
        <span className="small muted">
          A delivery fee of {naira(fee)} is added to each order. Your food arrives at once.
        </span>
        <div className="row between small">
          <span className="muted">Wallet</span>
          <span className="mono">{naira(wallet)}</span>
        </div>
        <div className="row" style={{ gap: 12 }}>
          <div className="grow">
            <Meter label="Food" value={state.character.food ?? 100} tone="food" />
          </div>
          <div className="grow">
            <Meter label="Water" value={state.character.hydration ?? 100} />
          </div>
        </div>
      </Card>

      {error ? <Banner tone="bad">{error}</Banner> : null}
      {notice ? <Banner tone="good">{notice}</Banner> : null}

      <div className="row between">
        <span className="section-label">Menu</span>
        <button className="btn btn-sm btn-ghost" disabled={loading} onClick={() => void load()}>
          {loading ? "…" : "Refresh"}
        </button>
      </div>
      {loading && !menu ? <Empty>Loading menu…</Empty> : null}
      {(menu?.meals ?? []).map((meal) => (
        <Card key={meal.id}>
          <div className="row between">
            <span style={{ fontWeight: 650, fontSize: 13.5 }}>{meal.name}</span>
            <span className="mono">{naira(meal.price + fee)}</span>
          </div>
          <span className="small muted">
            Food +{meal.nutrition ?? 0} · Water +{meal.hydration ?? 0} · Energy +6
          </span>
          <span className="small muted">
            Meal {naira(meal.price)} + delivery {naira(fee)}
          </span>
          <button
            className="btn btn-sm btn-accent btn-block"
            style={{ marginTop: 8 }}
            disabled={ordering !== null}
            onClick={() => void order(meal.id)}
          >
            {ordering === meal.id ? "Ordering…" : `Order · ${naira(meal.price + fee)}`}
          </button>
        </Card>
      ))}
    </div>
  );
}
