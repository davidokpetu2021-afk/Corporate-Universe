import { Suspense, lazy, useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import Layout from "./components/Layout";
import LekotaBriefing from "./components/LekotaBriefing";
import { PortraitViewerHost } from "./components/PortraitViewer";

import { GameProvider, useGame } from "./state/GameContext";

const AdminScreen = lazy(() => import("./screens/AdminScreen"));
const Onboarding = lazy(() => import("./screens/Onboarding"));
const HomeScreen = lazy(() => import("./screens/HomeScreen"));
const WorldScreen = lazy(() => import("./screens/WorldScreen"));
const LocationScreen = lazy(() => import("./screens/LocationScreen"));
const CareerScreen = lazy(() => import("./screens/CareerScreen"));
const MoreScreen = lazy(() => import("./screens/MoreScreen"));
const NotificationsScreen = lazy(() => import("./screens/NotificationsScreen"));
const PeopleScreen = lazy(() => import("./screens/PeopleScreen"));
const TalkScreen = lazy(() => import("./screens/TalkScreen"));
const FinanceScreen = lazy(() => import("./screens/FinanceScreen"));
const LedgerScreen = lazy(() => import("./screens/LedgerScreen"));
const BusinessScreen = lazy(() => import("./screens/BusinessScreen"));
const ProfileScreen = lazy(() => import("./screens/ProfileScreen"));
const LifeScreen = lazy(() => import("./screens/LifeScreen"));
const AboutScreen = lazy(() => import("./screens/AboutScreen"));
const GameOverScreen = lazy(() => import("./screens/GameOverScreen"));
const PhoneScreen = lazy(() => import("./screens/phone/PhoneScreen"));

function LazyFallback() {
  return (
    <div className="center-load">
      <div className="spinner" />
    </div>
  );
}

function Root() {
  const { state, loading, config, error } = useGame();
  const location = useLocation();
  const [briefing, setBriefing] = useState(false);

  useEffect(() => {
    if (!state || state.gameOver) return;
    try {
      if (window.sessionStorage.getItem("cuniverse.show-briefing") === "1") setBriefing(true);
    } catch {
      // The brief is still available from Profile.
    }
  }, [state]);

  if (location.pathname === "/admin") {
    return (
      <Suspense fallback={<LazyFallback />}>
        <AdminScreen />
      </Suspense>
    );
  }

  if (loading) {
    return (
      <div className="center-load">
        <div className="spinner" />
        <span>Opening Lekota…</span>
      </div>
    );
  }

  if (!state) {
    if (!config) {
      return (
        <div className="center-load">
          <span>{error ?? "The game server is not reachable."}</span>
        </div>
      );
    }
    return (
      <Suspense fallback={<LazyFallback />}>
        <Onboarding />
      </Suspense>
    );
  }

  if (state.gameOver) {
    return (
      <Suspense fallback={<LazyFallback />}>
        <GameOverScreen />
      </Suspense>
    );
  }

  return (
    <>
    <Suspense fallback={<LazyFallback />}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<HomeScreen />} />
          <Route path="phone" element={<PhoneScreen />} />
          <Route path="phone/:appId" element={<PhoneScreen />} />
          <Route path="phone/messages/:npcId" element={<PhoneScreen />} />
          <Route path="phone/linkedwork/:applicationId" element={<PhoneScreen />} />
          <Route path="world" element={<WorldScreen />} />
          <Route path="world/:locationId" element={<LocationScreen />} />
          <Route path="career" element={<CareerScreen />} />
          <Route path="life" element={<LifeScreen />} />
          <Route path="more" element={<MoreScreen />} />
          <Route path="notifications" element={<NotificationsScreen />} />
          <Route path="people" element={<PeopleScreen />} />
          <Route path="people/talk/:npcId" element={<TalkScreen />} />
          <Route path="finance" element={<FinanceScreen />} />
          <Route path="ledger" element={<LedgerScreen />} />
          <Route path="business" element={<BusinessScreen />} />
          <Route path="profile" element={<ProfileScreen />} />
          <Route path="more/about" element={<AboutScreen />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </Suspense>
    {briefing ? <LekotaBriefing onClose={() => setBriefing(false)} /> : null}
    <PortraitViewerHost />
    </>
  );
}

export default function App() {
  useEffect(() => {
    // Dark theme only. Eye comfort is disabled.
    document.documentElement.dataset.theme = "dark";
    delete document.documentElement.dataset.comfort;
  }, []);

  return (
    <GameProvider>
      <Root />
    </GameProvider>
  );
}
