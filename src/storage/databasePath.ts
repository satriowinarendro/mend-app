// SQLite returns an absolute filesystem path on Android and iOS. Expo
// FileSystem expects a file URI, including escaping URI-reserved characters.
export function databaseFileDirectoryUri(directory: string): string {
  if (directory.startsWith("file:/")) return directory;
  if (!directory.startsWith("/")) {
    throw new Error("Storage directory unavailable");
  }
  return "file://" + directory.split("/").map(encodeURIComponent).join("/");
}
