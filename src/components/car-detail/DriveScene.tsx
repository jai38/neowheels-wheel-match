import React, { useEffect, useRef, useState } from "react";
import carBackground from "@/assets/car_background.jpg";
import type { CarCanvasRef, CarGeometry } from "@/components/CarCanvas";
import { TYRE_RADIUS_METRES, type DriveEngine } from "@/lib/drive/driveEngine";
import { RoadScene, type RoadView } from "@/lib/drive/roadScene";

/** Drawing more pixels than this costs battery without looking any better. */
const MAX_WIDTH = 1920;

interface DriveSceneProps {
  engine: DriveEngine;
  carCanvasRef: React.RefObject<CarCanvasRef>;
  geometry: CarGeometry | null;
}

/** The moving road behind the car. Lines itself up with the car's tyres. */
export const DriveScene: React.FC<DriveSceneProps> = ({
  engine,
  carCanvasRef,
  geometry,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [scene, setScene] = useState<RoadScene | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;

    const photo = new Image();
    photo.onload = () => {
      if (cancelled) return;
      try {
        setScene(new RoadScene(canvas, photo));
      } catch (error) {
        console.warn("Moving road unavailable, showing the photo instead:", error);
        setFailed(true);
      }
    };
    photo.onerror = () => !cancelled && setFailed(true);
    photo.src = carBackground;

    const onLost = () => !cancelled && setFailed(true);
    canvas.addEventListener("webglcontextlost", onLost);
    return () => {
      cancelled = true;
      canvas.removeEventListener("webglcontextlost", onLost);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    // The section that holds both this scene and the car.
    const section = canvas?.parentElement?.offsetParent as HTMLElement | null;
    if (!canvas || !section || !scene || !geometry || failed) return;

    let view: RoadView | null = null;
    let last = { distance: engine.travelled, metresPerSecond: 0 };
    const draw = () => view && scene.draw(view, last);

    const measure = () => {
      const car = carCanvasRef.current?.getCanvas();
      if (!car) return;
      const area = section.getBoundingClientRect();
      if (!area.width || !area.height) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 2, MAX_WIDTH / area.width);
      canvas.width = Math.round(area.width * ratio);
      canvas.height = Math.round(area.height * ratio);

      // offset* ignores the car's own lean and lunge, unlike getBoundingClientRect.
      let left = 0;
      let top = 0;
      for (
        let el: HTMLElement | null = car;
        el && el !== section;
        el = el.offsetParent as HTMLElement | null
      ) {
        left += el.offsetLeft;
        top += el.offsetTop;
      }
      const scale = (car.offsetWidth / geometry.width) * ratio;
      view = {
        width: canvas.width,
        height: canvas.height,
        contactY: top * ratio + geometry.contactY * scale,
        centreX: left * ratio + geometry.centreX * scale,
        pixelsPerMetre: (geometry.tyreRadius / TYRE_RADIUS_METRES) * scale,
      };
      draw();
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(section);
    const stopListening = engine.onFrame((frame) => {
      last = frame;
      draw();
    });
    return () => {
      observer.disconnect();
      stopListening();
    };
  }, [scene, geometry, failed, engine, carCanvasRef]);

  return (
    <div className="absolute inset-0 z-0" aria-hidden="true">
      {failed ? (
        <div
          className="absolute inset-0 bg-cover bg-center bg-no-repeat"
          style={{ backgroundImage: `url(${carBackground})` }}
        />
      ) : (
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      )}
    </div>
  );
};
