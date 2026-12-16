import { useEffect } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import Onboarding from "./screens/Onboarding";
import HomeScreen from "./screens/HomeScreen";
import WorldScreen from "./screens/WorldScreen";
import LocationScreen from "./screens/LocationScreen";
import CareerScreen from "./screens/CareerScreen";
import MoreScreen, { applyComfortSetting } from "./screens/MoreScreen";
import NotificationsScreen from "./screens/NotificationsScreen";
import PeopleScreen from "./screens/PeopleScreen";
import TalkScreen from "./screens/TalkScreen";
import FinanceScreen from "./screens/FinanceScreen";
import BusinessScreen from "./screens/BusinessScreen";
import ProfileScreen from "./screens/ProfileScreen";
import LifeScreen from "./screens/LifeScreen";
import AboutScreen from "./screens/AboutScreen";
import PhoneScreen from "./screens/phone/PhoneScreen";
import { GameProvider, useGame } from "./state/GameContext";

function Root() {
  const { state, loading, config, error } = useGame();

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
    return <Onboarding />;
  }

  return (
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
        <Route path="business" element={<BusinessScreen />} />
        <Route path="profile" element={<ProfileScreen />} />
        <Route path="more/about" element={<AboutScreen />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  useEffect(() => {
    try {
      applyComfortSetting(localStorage.getItem("cuniverse.comfort") === "on");
    } catch {
      applyComfortSetting(false);
    }
  }, []);

  return (
    <GameProvider>
      <Root />
    </GameProvider>
  );
}
