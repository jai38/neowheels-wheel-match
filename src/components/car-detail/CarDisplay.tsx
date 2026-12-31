import React from "react";
import { Button } from "@/components/ui/button";
import { Maximize2 } from "lucide-react";
import CarCanvas, { CarCanvasRef, CarGeometry } from "@/components/CarCanvas";
import { DownloadIcon } from "@/components/icons/DownloadIcon";
import { cn } from "@/lib/utils";
import type { Car } from "@/lib/api";
import type { DriveEngine } from "@/lib/drive/driveEngine";
import { DriveControls } from "./DriveControls";
import { Speedometer } from "./Speedometer";

interface CarDisplayProps {
  car: Car;
  carImageUrl: string;
  isMobile: boolean;
  handleCanvasClick: () => void;
  carCanvasRef: React.RefObject<CarCanvasRef>;
  wheelImage: string;
  handleDownloadImage: () => void;
  wheelSize?: number;
  engine: DriveEngine;
  onGeometry: (geometry: CarGeometry) => void;
}

export const CarDisplay: React.FC<CarDisplayProps> = ({
  car,
  carImageUrl,
  isMobile,
  handleCanvasClick,
  carCanvasRef,
  wheelImage,
  handleDownloadImage,
  wheelSize,
  engine,
  onGeometry,
}) => {
  // console.log("Rendering CarDisplay:", { carImageUrl, wheelImage }); // Removed log for cleanliness

  if (!carImageUrl) {
    return (
      <div className="w-full relative flex items-center justify-center min-h-[400px] bg-muted rounded-lg">
        <p className="text-muted-foreground">No car image available</p>
      </div>
    );
  }

  return (
    <div className="w-full relative">
      <div
        className={cn("relative", isMobile && "cursor-pointer")}
        onClick={isMobile ? handleCanvasClick : undefined}>
        <CarCanvas
          ref={carCanvasRef}
          carImage={carImageUrl}
          wheelImage={wheelImage}
          x_front={car.x_front ?? 0}
          y_front={car.y_front ?? 0}
          x_rear={car.x_rear ?? 0}
          y_rear={car.y_rear ?? 0}
          wheelSize={wheelSize || car.wheelSize}
          engine={engine}
          onGeometry={onGeometry}
        />
        <Button
          onClick={(e) => {
            e.stopPropagation();
            handleDownloadImage();
          }}
          disabled={!car}
          variant="default"
          size="icon"
          className="absolute bottom-2 right-2 h-12 w-12 sm:h-14 sm:w-14 sm:bottom-4 sm:right-4 bg-primary text-primary-foreground hover:bg-primary/90 shadow-lg rounded-full z-10"
          aria-label="Download Car Image">
          <DownloadIcon className="w-6 h-6 sm:w-7 sm:h-7" />
        </Button>
      </div>
      <Speedometer
        engine={engine}
        className="pointer-events-none absolute right-0 top-0 z-10 h-24 w-24 -translate-y-9 sm:h-36 sm:w-36 sm:-translate-y-12 lg:h-48 lg:w-48 xl:h-56 xl:w-56"
      />
      <DriveControls
        engine={engine}
        className="relative z-10 mt-2 lg:absolute lg:bottom-4 lg:left-1/2 lg:mt-0 lg:w-[26rem] lg:-translate-x-1/2"
      />
    </div>
  );
};
