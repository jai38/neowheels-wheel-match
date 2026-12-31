import React, { useRef, useEffect, useImperativeHandle, useState } from "react";
import { Loader } from "lucide-react";
import {
  TYRE_RADIUS_METRES,
  type DriveEngine,
  type DriveFrame,
} from "@/lib/drive/driveEngine";
import { SpinningWheel } from "@/lib/drive/wheelBlur";

interface CarCanvasProps {
  carImage: string;
  wheelImage: string;
  x_front: number;
  y_front: number;
  x_rear: number;
  y_rear: number;
  wheelSize?: number;
  engine?: DriveEngine;
  onGeometry?: (geometry: CarGeometry) => void;
}

/** Where the car sits in its own picture, in picture pixels. */
export interface CarGeometry {
  width: number;
  height: number;
  /** Bottom of the tyres. */
  contactY: number;
  /** Midpoint between the two wheels. */
  centreX: number;
  tyreRadius: number;
}

export interface CarCanvasRef {
  getCanvas: () => HTMLCanvasElement | null;
  /** The car parked with crisp wheels, even while the one on screen is moving. */
  getStillCanvas: () => HTMLCanvasElement | null;
}

interface Point {
  x: number;
  y: number;
}

const loadImage = (url: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });

/** Distance from a wheel's centre down to the bottom of its tyre. */
const measureTyre = (car: HTMLImageElement, wheel: Point, fallback: number) => {
  try {
    const column = document.createElement("canvas");
    column.width = 1;
    column.height = car.height;
    const ctx = column.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(car, -Math.round(wheel.x), 0);
    const { data } = ctx.getImageData(0, 0, 1, car.height);
    // The tyre is solid; the shadow under it is see-through.
    for (let y = car.height - 1; y > wheel.y; y--) {
      if (data[y * 4 + 3] > 200) return y - wheel.y;
    }
  } catch {
    // The picture cannot be read; the fallback is close enough.
  }
  return fallback;
};

const CarCanvas = React.forwardRef<CarCanvasRef, CarCanvasProps>(
  (
    {
      carImage,
      wheelImage,
      x_front,
      y_front,
      x_rear,
      y_rear,
      wheelSize = 300,
      engine,
      onGeometry,
    },
    ref,
  ) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const drawRef = useRef<((frame?: DriveFrame) => void) | null>(null);
    const stillRef = useRef<(() => HTMLCanvasElement) | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    useImperativeHandle(ref, () => ({
      getCanvas: () => canvasRef.current,
      getStillCanvas: () => stillRef.current?.() ?? canvasRef.current,
    }));

    useEffect(() => {
      const canvas = canvasRef.current;
      const context = canvas?.getContext("2d");
      if (!canvas || !context || !carImage) {
        setIsLoading(false);
        return;
      }

      // Picking another wheel while driving should not interrupt the drive.
      const driving = !!engine && engine.phase !== "idle";
      if (!driving) setIsLoading(true);

      let isMounted = true;

      const render = async () => {
        try {
          const [carImg, wheelImg] = await Promise.all([
            loadImage(carImage),
            wheelImage
              ? loadImage(wheelImage).catch((error) => {
                  console.error("CarCanvas: Error loading wheel:", error);
                  return null;
                })
              : null,
          ]);
          if (!isMounted) return;

          const { width, height } = carImg;
          const front = { x: x_front ?? width * 0.25, y: y_front ?? height * 0.7 };
          const rear = { x: x_rear ?? width * 0.75, y: y_rear ?? height * 0.7 };
          const wheels = [front, rear];

          const tyres = wheels.map((w) => measureTyre(carImg, w, wheelSize * 0.6));
          const tyreRadius = (tyres[0] + tyres[1]) / 2;
          const geometry: CarGeometry = {
            width,
            height,
            contactY: (front.y + tyres[0] + rear.y + tyres[1]) / 2,
            centreX: (front.x + rear.x) / 2,
            tyreRadius,
          };

          const paintStill = (ctx: CanvasRenderingContext2D) => {
            ctx.clearRect(0, 0, width, height);
            ctx.drawImage(carImg, 0, 0);
            if (!wheelImg) return;
            for (const w of wheels) {
              ctx.drawImage(
                wheelImg,
                w.x - wheelSize / 2,
                w.y - wheelSize / 2,
                wheelSize,
                wheelSize,
              );
            }
          };

          const spinning = wheelImg ? new SpinningWheel(wheelImg, wheelSize) : null;

          const paintMoving = (frame: DriveFrame) => {
            // The car faces left, so its wheels roll anticlockwise.
            const angle = -((frame.distance / TYRE_RADIUS_METRES) % (Math.PI * 2));
            const turnRate = frame.metresPerSecond / TYRE_RADIUS_METRES;

            // The body leans on its springs and shivers slightly; the wheels stay planted.
            const shiver =
              Math.sin(frame.distance * 2.1) * Math.sin(frame.distance * 0.77);
            const lift = shiver * Math.min(1.6, frame.mph / 40);
            const lean = frame.load * 0.005;

            context.setTransform(1, 0, 0, 1, 0, 0);
            context.clearRect(0, 0, width, height);
            context.translate(geometry.centreX, front.y);
            context.rotate(lean);
            context.translate(-geometry.centreX, -front.y + lift);
            context.drawImage(carImg, 0, 0);

            context.setTransform(1, 0, 0, 1, 0, 0);
            context.save();
            context.beginPath();
            wheels.forEach((w, i) => {
              context.moveTo(w.x + tyres[i], w.y);
              context.arc(w.x, w.y, tyres[i], 0, Math.PI * 2);
            });
            context.clip();
            context.drawImage(carImg, 0, 0);
            context.restore();

            if (!spinning) return;
            const wheel = spinning.at(turnRate, frame.dt);
            for (const w of wheels) {
              context.setTransform(1, 0, 0, 1, w.x, w.y);
              context.rotate(angle);
              context.drawImage(wheel, -wheelSize / 2, -wheelSize / 2, wheelSize, wheelSize);
            }
            context.setTransform(1, 0, 0, 1, 0, 0);
          };

          if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
          }

          drawRef.current = (frame) =>
            frame ? paintMoving(frame) : paintStill(context);
          stillRef.current = () => {
            const still = document.createElement("canvas");
            still.width = width;
            still.height = height;
            paintStill(still.getContext("2d")!);
            return still;
          };

          // While driving, the next animation frame draws the new wheel.
          if (!engine || engine.phase === "idle") drawRef.current();
          onGeometry?.(geometry);
        } catch (error) {
          console.error("CarCanvas: Error loading images:", error);
        } finally {
          if (isMounted) setIsLoading(false);
        }
      };

      render();

      return () => {
        isMounted = false;
      };
    }, [carImage, wheelImage, x_front, y_front, x_rear, y_rear, wheelSize, engine, onGeometry]);

    useEffect(() => {
      if (!engine) return;
      return engine.onFrame((frame) => {
        drawRef.current?.(frame);
        if (canvasRef.current) {
          // Surge forward (left) when pulling away, settle back when braking.
          canvasRef.current.style.transform = `translate3d(${(-frame.load * 1.1).toFixed(3)}%, 0, 0)`;
        }
      });
    }, [engine]);

    return (
      <div className="relative w-full h-auto">
        {isLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/10 backdrop-blur-sm z-10 rounded-lg">
            <Loader className="w-8 h-8 animate-spin text-primary" />
          </div>
        )}
        <canvas ref={canvasRef} style={{ width: "100%", height: "auto" }} />
      </div>
    );
  },
);

CarCanvas.displayName = "CarCanvas";
export default CarCanvas;
