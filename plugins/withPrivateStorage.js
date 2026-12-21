const {
  AndroidConfig,
  withAndroidManifest,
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
