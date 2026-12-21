import { decodeFixture, encodeFixture } from "../fixtureBackup";

describe("foundation fixture backup", () => {
  it("round trips empty and fictional records", () => {
    for (const body of [null, "Fictional journal entry"]) {
      expect(decodeFixture(encodeFixture(body)).body).toBe(body);
    }
  });

  it("rejects invalid, unsupported, and oversized files", () => {
    for (const input of [
      "{",
      "null",
      '{"format":"mend-foundation-fixture","version":2,"body":null}',
      '{"format":"mend-foundation-fixture","version":1,"body":42}',
      " ".repeat(4097),
    ]) {
      expect(() => decodeFixture(input)).toThrow();
    }
  });
});
