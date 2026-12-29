import React, { useEffect, useRef, useState } from "react";
import { colors, radius, spacing } from "../../theme";
import type { PlanPickerDialogProps } from "./PlanPickerDialog";

// The browser uses its own accessible date and time controls for UI verification.
export function PlanPickerDialog({
  mode,
  value,
  onConfirm,
  onDismiss,
}: PlanPickerDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selection, setSelection] = useState(value);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  const title = mode === "date" ? "Choose a date" : "Choose a due time";
  return (
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onDismiss();
      }}
      style={{
        border: `1px solid ${colors.border}`,
        borderRadius: radius.control,
        background: colors.surface,
        color: colors.text,
        padding: spacing.base,
        maxWidth: "calc(100% - 48px)",
        fontFamily: "DMSans_400Regular, sans-serif",
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (selection) onConfirm(selection);
        }}
        style={{ display: "grid", gap: spacing.base }}
      >
        <label>
          {title}
          <input
            autoFocus
            required
            type={mode}
            min={mode === "date" ? "1900-01-01" : undefined}
            max={mode === "date" ? "9998-12-31" : undefined}
            value={selection}
            onChange={(event) => setSelection(event.target.value)}
            style={{
              display: "block",
              fontSize: "1rem",
              minHeight: 48,
              maxWidth: "100%",
            }}
          />
        </label>
        <button type="submit" style={{ minHeight: 48 }}>
          Confirm {mode}
        </button>
        <button type="button" onClick={onDismiss} style={{ minHeight: 48 }}>
          Cancel
        </button>
      </form>
    </dialog>
  );
}
