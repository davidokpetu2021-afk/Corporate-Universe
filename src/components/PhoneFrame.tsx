import { ReactNode } from "react";
import { SilhouetteIcon } from "./Icons";

export function PhoneFrame({
  children,
  onHome,
  onBack,
  className = "",
}: {
  children: ReactNode;
  onHome: () => void;
  onBack: () => void;
  className?: string;
}) {
  return (
    <div className={`phone-frame ${className}`.trim()}>
      <span className="phone-btn phone-btn-vol-up" aria-hidden />
      <span className="phone-btn phone-btn-vol-down" aria-hidden />
      <span className="phone-btn phone-btn-power" aria-hidden />
      <div className="phone-device">
        <div className="phone-notch" aria-hidden>
          <span className="phone-camera" />
          <span className="phone-speaker" />
        </div>
        <div className="phone-screen">{children}</div>
        <div className="phone-nav">
          <button type="button" className="phone-nav-home" onClick={onHome} aria-label="Home">
            <SilhouetteIcon name="home" color="rgba(255,255,255,0.55)" size={20} />
          </button>
          <button type="button" className="phone-nav-back" onClick={onBack} aria-label="Back">
            <SilhouetteIcon name="back" color="rgba(255,255,255,0.55)" size={20} />
          </button>
        </div>
      </div>
    </div>
  );
}
