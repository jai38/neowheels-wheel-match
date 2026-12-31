import React from "react";
import { Play, Square } from "lucide-react";
import * as SliderPrimitive from "@radix-ui/react-slider";
import { MAX_SPEED, MIN_SPEED, type DriveEngine } from "@/lib/drive/driveEngine";
import { useDriveState } from "@/hooks/useDriveEngine";
import { cn } from "@/lib/utils";

/** Start/stop button and the speed to drive at. */
export const DriveControls: React.FC<{ engine: DriveEngine; className?: string }> = ({
  engine,
  className,
}) => {
  const { phase, target, secondsLeft } = useDriveState(engine);
  const running = phase === "accelerating" || phase === "cruising";

  const status =
    phase === "braking"
      ? "Slowing down"
      : phase === "accelerating"
        ? "Speeding up"
        : phase === "cruising"
          ? `Stops in ${secondsLeft}s`
          : "Set speed";

  return (
    <div
      className={cn(
        "flex items-center gap-4 rounded-full bg-[#0b0b0c]/90 py-2 pl-2 pr-6 text-white shadow-lg",
        className,
      )}>
      <button
        type="button"
        onClick={() => (running ? engine.stop() : engine.start())}
        className={cn(
          "flex h-12 w-28 shrink-0 items-center justify-center gap-2 rounded-full text-base font-semibold transition-colors",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black",
          running
            ? "bg-white text-black hover:bg-white/90"
            : "bg-primary text-primary-foreground hover:bg-primary/90",
        )}>
        {running ? (
          <Square className="h-4 w-4 fill-current" aria-hidden="true" />
        ) : (
          <Play className="h-4 w-4 fill-current" aria-hidden="true" />
        )}
        {running ? "Stop" : "Start"}
      </button>

      <div className="min-w-0 flex-1">
        <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm leading-tight">
          <span className="truncate text-white/75">{status}</span>
          <span className="whitespace-nowrap font-semibold tabular-nums">{target} km/h</span>
        </div>
        <SliderPrimitive.Root
          value={[target]}
          min={MIN_SPEED}
          max={MAX_SPEED}
          step={10}
          onValueChange={([kmh]) => engine.setTarget(kmh)}
          className="relative flex h-5 w-full touch-none select-none items-center">
          <SliderPrimitive.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-white/25">
            <SliderPrimitive.Range className="absolute h-full bg-primary" />
          </SliderPrimitive.Track>
          <SliderPrimitive.Thumb
            aria-label="Speed in kilometres per hour"
            className="block h-5 w-5 rounded-full border-2 border-primary bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          />
        </SliderPrimitive.Root>
      </div>
    </div>
  );
};
