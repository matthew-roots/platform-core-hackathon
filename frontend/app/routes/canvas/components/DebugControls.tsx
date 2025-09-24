import {
  Play,
  PauseSquare,
  SkipForward,
  RefreshCcw01,
} from "@untitledui/icons";
import { ButtonUtility } from "@/components/base/buttons/button-utility";
import { useState, useRef, useCallback, useEffect } from "react";

export const DebugControls = () => {
  const [position, setPosition] = useState({ x: 80, y: 50 }); // top-8 left-8 = 32px
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    startPosX: number;
    startPosY: number;
  }>({
    startX: 0,
    startY: 0,
    startPosX: 0,
    startPosY: 0,
  });

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      setIsDragging(true);
      dragRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        startPosX: position.x,
        startPosY: position.y,
      };
    },
    [position],
  );

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!isDragging) return;

      const deltaX = e.clientX - dragRef.current.startX;
      const deltaY = e.clientY - dragRef.current.startY;

      setPosition({
        x: dragRef.current.startPosX + deltaX,
        y: dragRef.current.startPosY + deltaY,
      });
    },
    [isDragging],
  );

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  // Add global mouse event listeners
  useEffect(() => {
    if (isDragging) {
      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
      return () => {
        document.removeEventListener("mousemove", handleMouseMove);
        document.removeEventListener("mouseup", handleMouseUp);
      };
    }
  }, [isDragging, handleMouseMove, handleMouseUp]);

  return (
    <div
      className={`absolute z-50 inline-flex items-center gap-3 border border-gray-300 p-3 rounded-lg bg-white shadow-sm select-none ${
        isDragging ? "cursor-grabbing" : "cursor-grab"
      }`}
      style={{ left: position.x, top: position.y }}
      onMouseDown={handleMouseDown}
    >
      <p>Debug:</p>

      <ButtonUtility
        size="sm"
        tooltip="Play"
        icon={Play}
        onClick={() => {}}
        className="bg-white"
      />
      <ButtonUtility
        size="sm"
        tooltip="Pause"
        icon={PauseSquare}
        onClick={() => {}}
        className="bg-white"
      />
      <ButtonUtility
        size="sm"
        tooltip="Skip step"
        icon={SkipForward}
        onClick={() => {}}
        className="bg-white"
      />
      <ButtonUtility
        size="sm"
        tooltip="Restart"
        icon={RefreshCcw01}
        onClick={() => {}}
        className="bg-white"
      />
    </div>
  );
};
