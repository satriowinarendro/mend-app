export interface FixtureBackup {
  format: "mend-foundation-fixture";
  version: 1;
  body: string | null;
}

export function encodeFixture(body: string | null): string {
  return JSON.stringify({
    format: "mend-foundation-fixture",
    version: 1,
    body,
  } satisfies FixtureBackup);
}

export function decodeFixture(input: string): FixtureBackup {
  if (input.length > 4096) throw new Error("Fixture too large");
  const value: unknown = JSON.parse(input);
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("Invalid fixture");
  }
  const record = value as Record<string, unknown>;
  if (
    Object.keys(record).length !== 3 ||
    record.format !== "mend-foundation-fixture" ||
    record.version !== 1 ||
    !(
      record.body === null ||
      (typeof record.body === "string" && record.body.length <= 1024)
    )
  ) {
    throw new Error("Invalid fixture");
  }
  return { format: record.format, version: record.version, body: record.body };
}
