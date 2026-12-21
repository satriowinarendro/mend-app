import { File, Paths } from "expo-file-system";
import { decodeFixture, encodeFixture } from "./fixtureBackup";

// Only a fixed synthetic value is written to the app's cache.
export async function checkFixtureFile(): Promise<boolean> {
  const file = new File(Paths.cache, "mend-foundation-fixture.json");
  file.create({ overwrite: true });
  try {
    const body = "Fictional journal entry";
    file.write(encodeFixture(body));
    return decodeFixture(await file.text()).body === body;
  } finally {
    if (file.exists) file.delete();
  }
}
