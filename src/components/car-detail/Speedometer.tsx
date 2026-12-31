import React, { useEffect, useRef } from "react";
import { MAX_SPEED, type DriveEngine } from "@/lib/drive/driveEngine";
import { useDriveState } from "@/hooks/useDriveEngine";

const START = -130;
const SWEEP = 260;

const angleFor = (kmh: number) => START + (kmh / MAX_SPEED) * SWEEP;

const pointAt = (kmh: number, radius: number) => {
  const a = ((angleFor(kmh) - 90) * Math.PI) / 180;
  return { x: 100 + radius * Math.cos(a), y: 100 + radius * Math.sin(a) };
};

const arcPath = (radius: number) => {
  const from = pointAt(0, radius);
  const to = pointAt(MAX_SPEED, radius);
  return `M ${from.x} ${from.y} A ${radius} ${radius} 0 1 1 ${to.x} ${to.y}`;
};

const TICKS = Array.from({ length: MAX_SPEED / 10 + 1 }, (_, i) => i * 10);
const ARC = arcPath(86);

/** The dial. The needle moves every frame without re-rendering React. */
export const Speedometer: React.FC<{ engine: DriveEngine; className?: string }> = ({
  engine,
  className,
}) => {
  const { target } = useDriveState(engine);
  const needleRef = useRef<SVGGElement>(null);
  const trailRef = useRef<SVGPathElement>(null);
  const numberRef = useRef<SVGTextElement>(null);

  useEffect(
    () =>
      engine.onFrame(({ kmh }) => {
        needleRef.current?.setAttribute("transform", `rotate(${angleFor(kmh)} 100 100)`);
        trailRef.current?.setAttribute("stroke-dashoffset", `${1 - kmh / MAX_SPEED}`);
        if (numberRef.current) numberRef.current.textContent = `${Math.round(kmh)}`;
      }),
    [engine],
  );

  const marker = pointAt(target, 86);

  return (
    <svg
      viewBox="0 0 200 200"
      className={className}
      role="img"
      aria-label={`Speedometer, set to ${target} kilometres per hour`}>
      <circle cx="100" cy="100" r="98" fill="#0b0b0c" fillOpacity="0.86" />
      <circle cx="100" cy="100" r="97" fill="none" stroke="#fff" strokeOpacity="0.18" strokeWidth="1.5" />
      <path d={ARC} fill="none" stroke="#fff" strokeOpacity="0.14" strokeWidth="6" strokeLinecap="round" />
      <path
        ref={trailRef}
        d={ARC}
        pathLength={1}
        fill="none"
        stroke="hsl(var(--primary))"
        strokeWidth="6"
        strokeDasharray="1 1"
        strokeDashoffset="1"
      />

      {TICKS.map((kmh) => {
        const major = kmh % 40 === 0;
        const outer = pointAt(kmh, 79);
        const inner = pointAt(kmh, major ? 69 : 74);
        const label = pointAt(kmh, 57);
        return (
          <g key={kmh}>
            <line
              x1={outer.x}
              y1={outer.y}
              x2={inner.x}
              y2={inner.y}
              stroke="#fff"
              strokeOpacity={major ? 0.95 : 0.45}
              strokeWidth={major ? 2.4 : 1.2}
            />
            {major && (
              <text
                x={label.x}
                y={label.y}
                fill="#fff"
                fontSize="14"
                fontWeight="600"
                textAnchor="middle"
                dominantBaseline="central">
                {kmh}
              </text>
            )}
          </g>
        );
      })}

      {/* The chosen speed */}
      <circle cx={marker.x} cy={marker.y} r="6.5" fill="#fff" stroke="hsl(var(--primary))" strokeWidth="3" />

      <g ref={needleRef} transform={`rotate(${START} 100 100)`}>
        <path d="M 97.6 112 L 99.2 32 L 100.8 32 L 102.4 112 Z" fill="hsl(var(--primary))" />
      </g>
      <circle cx="100" cy="100" r="8" fill="#1d1d20" stroke="#fff" strokeOpacity="0.5" strokeWidth="1.5" />

      <text
        ref={numberRef}
        x="100"
        y="163"
        fill="#fff"
        fontSize="30"
        fontWeight="700"
        textAnchor="middle"
        style={{ fontVariantNumeric: "tabular-nums" }}>
        0
      </text>
      <text x="100" y="179" fill="#fff" fillOpacity="0.7" fontSize="13" textAnchor="middle">
        km/h
      </text>
    </svg>
  );
};
