const {
  AndroidConfig,
  withAndroidManifest,
  withMainActivity,
  withDangerousMod,
} = require("expo/config-plugins");
const fs = require("node:fs/promises");
const path = require("node:path");

const domains = [
  "root",
  "file",
  "database",
  "sharedpref",
  "external",
  "device_root",
  "device_file",
  "device_database",
  "device_sharedpref",
];
const exclusions = domains
  .map((domain) => `  <exclude domain="${domain}" path="." />`)
  .join("\n");

module.exports = function withPrivateStorage(config) {
  config = withMainActivity(config, (mod) => {
    const activity = mod.modResults;
    if (activity.language !== "kt") {
      throw new Error("Mend privacy protection requires a Kotlin MainActivity");
    }
    const flag =
      "window.addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE)";
    if (!activity.contents.includes(flag)) {
      const anchor = "    super.onCreate(null)";
      if (!activity.contents.includes(anchor)) {
        throw new Error(
          "MainActivity onCreate changed. Review FLAG_SECURE placement.",
        );
      }
      activity.contents = activity.contents.replace(
        anchor,
        `    ${flag}\n${anchor}`,
      );
    }
    return mod;
  });
  config = withAndroidManifest(config, (mod) => {
    const application = AndroidConfig.Manifest.getMainApplicationOrThrow(
      mod.modResults,
    );
    application.$["android:allowBackup"] = "false";
    application.$["android:fullBackupContent"] = "@xml/mend_backup_rules";
    application.$["android:dataExtractionRules"] =
      "@xml/mend_data_extraction_rules";
    return mod;
  });
  return withDangerousMod(config, [
    "android",
    async (mod) => {
      const dir = path.join(
        mod.modRequest.platformProjectRoot,
        "app/src/main/res/xml",
      );
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(
        path.join(dir, "mend_backup_rules.xml"),
        `<?xml version="1.0" encoding="utf-8"?>\n<full-backup-content>\n${exclusions}\n</full-backup-content>\n`,
      );
      const nested = exclusions.replace(/^/gm, "  ");
      await fs.writeFile(
        path.join(dir, "mend_data_extraction_rules.xml"),
        `<?xml version="1.0" encoding="utf-8"?>\n<data-extraction-rules>\n <cloud-backup>\n${nested}\n </cloud-backup>\n <device-transfer>\n${nested}\n </device-transfer>\n <cross-platform-transfer platform="ios">\n${nested}\n </cross-platform-transfer>\n</data-extraction-rules>\n`,
      );
      return mod;
    },
  ]);
};
