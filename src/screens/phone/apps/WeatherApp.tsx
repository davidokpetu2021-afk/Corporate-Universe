import { useGameState } from "../../../state/GameContext";
import { Card } from "../../../components/Bits";
import { shortDate } from "../../../lib/format";
import { LineIcon } from "../../../components/Icons";

export function WeatherApp() {
  const state = useGameState();
  const weather = state.weather;
  return (
    <div className="col" style={{ gap: 10 }}>
      <Card className="accent weather-hero">
        <span className="section-label">{weather.city} now</span>
        <div className="row" style={{ gap: 12, alignItems: "center" }}>
          <LineIcon name="weather" color="var(--accent-2)" size={42} />
          <div className="col">
            <span style={{ fontSize: 34, fontWeight: 700, lineHeight: 1 }}>{weather.current.high}°</span>
            <span className="small muted">{weather.current.label} · low {weather.current.low}°</span>
          </div>
        </div>
        <div className="row between small">
          <span className="muted">Rain chance</span>
          <span>{weather.current.rain}%</span>
        </div>
        <div className="row between small">
          <span className="muted">Humidity</span>
          <span>{weather.current.humidity}%</span>
        </div>

      </Card>

      <span className="section-label">Next days</span>
      {weather.forecast.map((day) => (
        <Card key={day.date}>
          <div className="row between">
            <div className="row" style={{ gap: 10 }}>
              <LineIcon name="weather" color="var(--accent-2)" size={22} />
              <div className="col">
                <span style={{ fontWeight: 650, fontSize: 13.5 }}>{shortDate(day.date)}</span>
                <span className="small muted">{day.label}</span>
              </div>
            </div>
            <div className="col" style={{ alignItems: "flex-end" }}>
              <span className="mono small">{day.high}° / {day.low}°</span>
              <span className="small muted">{day.rain}% rain</span>
            </div>
          </div>
        </Card>
      ))}

    </div>
  );
}
