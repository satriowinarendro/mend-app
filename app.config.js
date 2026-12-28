const config = require("./app.json").expo;

// Development builds need Metro. Release-like builds prohibit network access
// and permissions unrelated to the offline product.
module.exports = () => ({
  ...config,
  name:
    process.env.MEND_BUILD_VARIANT === "verification"
      ? "Mend Verification"
      : config.name,
  android: {
    ...config.android,
    package:
      process.env.MEND_BUILD_VARIANT === "development"
        ? "dev.mend.foundation.dev"
        : process.env.MEND_BUILD_VARIANT === "verification"
          ? "dev.mend.foundation.verification"
          : config.android.package,
    blockedPermissions:
      process.env.MEND_BUILD_VARIANT === "development"
        ? []
        : [
            "android.permission.INTERNET",
            "android.permission.READ_EXTERNAL_STORAGE",
            "android.permission.WRITE_EXTERNAL_STORAGE",
            "android.permission.READ_MEDIA_IMAGES",
            "android.permission.DETECT_SCREEN_CAPTURE",
            "android.permission.SYSTEM_ALERT_WINDOW",
            "android.permission.VIBRATE",
          ],
  },
});
