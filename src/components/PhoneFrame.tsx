import { ReactNode, useLayoutEffect, useRef, useState } from "react";
import { LineIcon } from "./Icons";

// The phone is drawn on one fixed canvas and scaled to fit the space between
// the top bar and the bottom nav. Every screen size shows the whole phone.
const DESIGN_WIDTH = 390;
const DESIGN_HEIGHT = 844;

function initialScale() {
  if (typeof window === "undefined") return 1;
  const next = Math.min(
    window.innerWidth / DESIGN_WIDTH,
    (window.innerHeight - 120) / DESIGN_HEIGHT,
  );
  return Math.max(0.2, Math.min(1.2, next));
}

export function PhoneFrame({
  children,
  onBack,
  className = "",
}: {
  children: ReactNode;
  onBack: () => void;
  className?: string;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(initialScale);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const measure = () => {
      const width = stage.clientWidth;
      const height = stage.clientHeight;
      if (!width || !height) return;
      const next = Math.min(width / DESIGN_WIDTH, height / DESIGN_HEIGHT);
      setScale(Math.max(0.2, Math.min(1.2, next)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="phone-stage" ref={stageRef}>
      <div
        className="phone-scaler"
        style={{ width: DESIGN_WIDTH * scale, height: DESIGN_HEIGHT * scale }}
      >
        <div
          className={`phone-frame ${className}`.trim()}
          style={{
            width: DESIGN_WIDTH,
            height: DESIGN_HEIGHT,
            transform: `scale(${scale})`,
          }}
        >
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
              <button type="button" className="phone-nav-back" onClick={onBack} aria-label="Back">
                <LineIcon name="back" size={20} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
