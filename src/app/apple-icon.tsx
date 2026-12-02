// Symbol für den Home-Bildschirm (iOS braucht ein PNG): dasselbe Motiv wie icon.svg, drei steigende Säulen.

import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

const bar = (left: number, height: number, color: string) => ({
  position: "absolute" as const,
  left,
  bottom: 34,
  width: 28,
  height,
  borderRadius: 5,
  background: color,
});

export default function AppleIcon() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: "#141414" }}>
      <div style={bar(37, 51, "#ffffff")} />
      <div style={bar(76, 79, "#ffffff")} />
      <div style={bar(115, 113, "#4d8ff0")} />
    </div>,
    size,
  );
}
