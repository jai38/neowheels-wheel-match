import React from "react";
import { cn } from "@/lib/utils";
import type { Car } from "@/lib/api";

interface ColorSelectorProps {
  /** One car per available color. */
  cars: Car[];
  currentColorId: number;
  onSelectColor: (colorId: number) => void;
}

export const ColorSelector: React.FC<ColorSelectorProps> = ({
  cars,
  currentColorId,
  onSelectColor,
}) => {
  if (cars.length < 2) return null;

  const current = cars.find((c) => c.colorId === currentColorId);

  return (
    <div className="container mx-auto flex items-center justify-between gap-4 px-4 pt-6 sm:justify-start">
      <p className="text-base text-gray-400">
        Paint:{" "}
        <span className="font-semibold text-white">{current?.color?.name}</span>
      </p>
      <div className="flex items-center" role="group" aria-label="Car color">
        {cars.map(({ colorId, color }) => {
          const isActive = colorId === currentColorId;
          return (
            <button
              key={colorId}
              type="button"
              onClick={() => onSelectColor(colorId)}
              aria-label={color?.name}
              aria-pressed={isActive}
              title={color?.name}
              className="group flex h-11 w-11 items-center justify-center rounded-full focus-visible:outline-none">
              <span
                className={cn(
                  "flex h-9 w-9 items-center justify-center rounded-full border-2 transition-colors group-focus-visible:ring-2 group-focus-visible:ring-white",
                  isActive
                    ? "border-white"
                    : "border-transparent group-hover:border-white/40",
                )}>
                <span
                  className="h-[26px] w-[26px] rounded-full border border-white/40"
                  style={{ backgroundColor: color?.colorCode }}
                />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
