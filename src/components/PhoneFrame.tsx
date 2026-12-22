import { ReactNode, useLayoutEffect, useRef, useState } from "react";
import { LineIcon } from "./Icons";

// The phone is drawn on one fixed canvas and scaled to fit the space between
// the top bar and the bottom nav. Every screen size shows the whole phone.
const DESIGN_WIDTH = 390;
const DESIGN_HEIGHT = 844;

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
  const [scale, setScale] = useState(1);
  const [measured, setMeasured] = useState(false);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const measure = () => {
      const width = stage.clientWidth;
      const height = stage.clientHeight;
      if (!width || !height) return;
      const next = Math.min(width / DESIGN_WIDTH, height / DESIGN_HEIGHT);
      setScale(Math.max(0.2, Math.min(1.2, next)));
      setMeasured(true);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    window.addEventListener("resize", measure);
    window.addEventListener("orientationchange", measure);
    // If the stage has no size yet, measure once more on the next frame.
    // Keep the frame hidden until a real size is known so it never flashes
    // at the wrong scale.
    const raf = requestAnimationFrame(() => {
      if (!stageRef.current) return;
      if (stageRef.current.clientWidth === 0 || stageRef.current.clientHeight === 0) {
        const next = Math.min(window.innerWidth / DESIGN_WIDTH, window.innerHeight / DESIGN_HEIGHT) * 0.9;
        setScale(Math.max(0.2, Math.min(1.2, next)));
      }
      setMeasured(true);
    });
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("orientationchange", measure);
    };
  }, []);

  return (
    <div className="phone-stage" ref={stageRef}>
      <div
        className="phone-scaler"
        style={{ width: DESIGN_WIDTH * scale, height: DESIGN_HEIGHT * scale, visibility: measured ? "visible" : "hidden" }}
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
