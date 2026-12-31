import { useEffect, useState, useSyncExternalStore } from "react";
import { DriveEngine } from "@/lib/drive/driveEngine";

/** One drive animation for as long as the component is on screen. */
export const useDriveEngine = () => {
  const [engine] = useState(() => new DriveEngine());
  useEffect(() => () => engine.dispose(), [engine]);
  return engine;
};

/** Re-renders when the phase, chosen speed or countdown changes, not every frame. */
export const useDriveState = (engine: DriveEngine) => {
  useSyncExternalStore(engine.onStateChange, engine.getSnapshot);
  return {
    phase: engine.phase,
    target: engine.target,
    secondsLeft: engine.secondsLeft,
  };
};
