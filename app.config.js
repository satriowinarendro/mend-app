const config = require("./app.json").expo;

// Debug builds need Metro. Release-like builds prohibit network access.
module.exports = () => ({
  ...config,
  android: {
    ...config.android,
    package:
      process.env.MEND_BUILD_VARIANT === "development"
        ? "dev.mend.foundation.dev"
        : config.android.package,
    blockedPermissions:
      process.env.MEND_BUILD_VARIANT === "development"
        ? []
        : ["android.permission.INTERNET"],
  },
});
