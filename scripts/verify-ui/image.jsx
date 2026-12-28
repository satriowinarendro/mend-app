// Browser-only substitute for Expo Image. The source is the real bundled SVG.
import React from "react";

export function Image({ source, style }) {
  return (
    <img
      alt=""
      src={source}
      style={{ ...style, objectFit: "cover", display: "block" }}
    />
  );
}
