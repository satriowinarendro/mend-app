import React from "react";
import { useLocalSearchParams } from "expo-router";
import { NoteDetailView } from "../../../screens/notes/NoteRouteViews";

export default function NoteRoute() {
  const { id, matches } = useLocalSearchParams<{
    id?: string;
    matches?: string;
  }>();
  const count =
    typeof matches === "string" && /^\d{1,7}$/.test(matches)
      ? Number(matches)
      : undefined;
  return (
    <NoteDetailView
      id={typeof id === "string" ? id : undefined}
      matches={count}
    />
  );
}
