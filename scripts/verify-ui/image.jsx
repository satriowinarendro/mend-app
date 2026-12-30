// Browser-only substitute for Expo Image. The source is the real bundled SVG.
import React from "react";

export function Image({
  source,
  style,
  contentFit = "cover",
  contentPosition = "center",
}) {
  return (
    <img
      alt=""
      src={source}
      style={{
        ...style,
        ...(style?.position === "absolute"
          ? { width: style.width ?? "100%", height: style.height ?? "100%" }
          : {}),
        objectFit: contentFit,
        objectPosition:
          typeof contentPosition === "string" ? contentPosition : "center",
        display: "block",
      }}
    />
  );
}
