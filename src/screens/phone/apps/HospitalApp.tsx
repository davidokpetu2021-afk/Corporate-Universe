import { useState } from "react";
import { Link } from "react-router-dom";
import { useGame, useGameState } from "../../../state/GameContext";
import { Banner, Card, Empty } from "../../../components/Bits";
import { clock, naira, shortDate } from "../../../lib/format";

export function HospitalApp() {
  const state = useGameState();
  const { payHospitalBill, registerBirth, finalCare, busy, error } = useGame();
  const [notice, setNotice] = useState<string | null>(null);
  const hospital = state.hospital;
  const bills = state.family?.medicalBills ?? [];
  const upcoming = state.family?.upcoming ?? [];
  const say = (line: string | null) => {
    if (line) setNotice(line);
  };

  if (!hospital) {
    return (
      <div className="col" style={{ gap: 10 }}>
        <Empty>No hospital record yet.</Empty>
      </div>
    );
  }

  return (
    <div className="col" style={{ gap: 10 }}>
      <Card className="accent">
        <span className="section-label">Hospital care</span>
        <span style={{ fontWeight: 650, fontSize: 14 }}>
          {hospital.atHospital ? hospital.hospitalName : "Not at a hospital"}
        </span>
        <span className="small muted">
          {hospital.atHospital
            ? hospital.note
            : "Travel to a hospital in World to see the family ward. Bills and visits for your family show here."}
        </span>
      </Card>

      {error ? <Banner tone="bad">{error}</Banner> : null}
      {notice ? <Banner tone="good">{notice}</Banner> : null}

      {hospital.terminalIllnessUntil ? (
        <Card className="accent">
          <span className="section-label">Final days</span>
          <span style={{ fontWeight: 650, fontSize: 14 }}>
            {hospital.finalDaysLeft ?? 0} day{hospital.finalDaysLeft === 1 ? "" : "s"} left
          </span>
          <span className="small muted">
            The illness will take your life when the countdown ends. Choose how to spend each day.
          </span>
          {hospital.finalCareDoneToday ? (
            <span className="small muted">You already chose for today. Rest and come back tomorrow.</span>
          ) : (
            <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
              <button
                className="btn btn-sm"
                disabled={busy !== null}
                onClick={() => void finalCare("loved-ones").then(say)}
              >
                Spend the day with loved ones
              </button>
              <button
                className="btn btn-sm"
                disabled={busy !== null}
                onClick={() => void finalCare("affairs").then(say)}
              >
                Put affairs in order
              </button>
              <button className="btn btn-sm" disabled={busy !== null} onClick={() => void finalCare("rest").then(say)}>
                Rest through the day
              </button>
            </div>
          )}
        </Card>
      ) : null}

      {hospital.atHospital ? (
        <>
          <span className="section-label">Family ward</span>
          {hospital.patients.length === 0 ? (
            <Empty>No relative is under care here now.</Empty>
          ) : (
            <Card>
              {hospital.patients.map((patient) => (
                <div key={patient.id} className="col" style={{ gap: 4, marginTop: 4 }}>
                  <div className="row between">
                    <span style={{ fontWeight: 650 }}>
                      {patient.patient_name} · {patient.relationship}
                    </span>
                    <span className="pill">{patient.department}</span>
                  </div>
                  <span className="small muted">
                    {patient.type.replace(/_/g, " ")} · {patient.status}
                    {patient.attended_at ? ` · seen ${shortDate(patient.attended_at)}` : ""}
                  </span>
                  <span className="small muted">Clinician: {patient.clinician}</span>
                  {patient.findings ? (
                    <div className="col" style={{ gap: 2 }}>
                      <span className="section-label">Report</span>
                      <span className="small">{patient.findings}</span>
                    </div>
                  ) : null}
                  {patient.instructions ? <span className="small muted">{patient.instructions}</span> : null}
                  {patient.follow_up_at ? (
                    <span className="small muted">Follow-up {shortDate(patient.follow_up_at)}</span>
                  ) : null}
                  {patient.type === "delivery" && patient.status === "completed" ? (
                    <button
                      className="btn btn-sm"
                      disabled={busy !== null}
                      onClick={() => void registerBirth(patient.id).then(say)}
                    >
                      {busy === "family" ? "Sending…" : "Complete birth registration"}
                    </button>
                  ) : null}
                </div>
              ))}
            </Card>
          )}
        </>
      ) : null}

      <span className="section-label">Medical bills</span>
      {bills.length === 0 ? (
        <Empty>No medical bills.</Empty>
      ) : (
        <Card>
          {bills.map((bill) => (
            <div key={bill.id} className="col" style={{ gap: 2, marginBottom: 4 }}>
              <div className="row between small">
                <span>
                  {bill.title} · {naira(bill.amount)}
                </span>
                <span className={`pill ${bill.status === "paid" ? "good" : ""}`}>{bill.status.replace(/_/g, " ")}</span>
              </div>
              {bill.status === "unpaid" ? (
                <button
                  className="btn btn-sm btn-accent"
                  disabled={busy !== null}
                  onClick={() => void payHospitalBill(bill.id).then(say)}
                >
                  {busy === "hospital" ? "Paying…" : `Pay ${naira(bill.amount)} · ${bill.hoursLeft}h left`}
                </button>
              ) : (
                <span className="small muted">{bill.note ?? ""}</span>
              )}
            </div>
          ))}
        </Card>
      )}

      {upcoming.length > 0 ? (
        <>
          <span className="section-label">Next hospital visits for Kemi</span>
          <Card>
            {upcoming.map((visit) => (
              <div key={visit.id} className="row between small">
                <span>{visit.type}</span>
                <span className="muted">
                  {shortDate(visit.scheduled_at)} {clock(visit.scheduled_at)}
                </span>
              </div>
            ))}
          </Card>
        </>
      ) : null}

      <span className="section-label">Hospitals in World</span>
      <Card>
        <Link className="btn btn-sm btn-block" to="/world/meridian-general-hospital">
          Meridian General Hospital
        </Link>
        <Link className="btn btn-sm btn-block" to="/world/palm-grove-private-clinic">
          Palm Grove Private Clinic
        </Link>
        <Link className="btn btn-sm btn-block" to="/world/railway-maternity-clinic">
          Railway Maternity &amp; Child Clinic
        </Link>
        <span className="small muted">Open a hospital page in World to travel there and meet the staff.</span>
      </Card>
    </div>
  );
}
