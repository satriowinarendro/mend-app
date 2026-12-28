// A transient handoff keeps private search text out of route parameters.
let pendingSearch = "";

export function prepareArchiveSearch(search = ""): void {
  pendingSearch = search;
}

export function readArchiveSearch(): string {
  return pendingSearch;
}

export function clearArchiveSearch(): void {
  pendingSearch = "";
}
