// Applied only in the isolated QA build directory.
const { withAndroidManifest, withAppBuildGradle } = require("expo/config-plugins");

module.exports = function withQaAndroid(config) {
  config = withAndroidManifest(config, mod => {
    mod.modResults.manifest.application[0].$["android:usesCleartextTraffic"] = "true";
    return mod;
  });
  return withAppBuildGradle(config, mod => {
    let source = mod.modResults.contents;
    source = source.replace(/\n\s*schoolRelease\s*\{[^}]*\}/, "");
    source = source.replaceAll("signingConfigs.schoolRelease", "signingConfigs.debug");
    // Keep Windows CMake object paths short enough for Ninja.
    if (!source.includes("buildStagingDirectory")) {
      source = source.replace(/\nandroid \{/, "\nandroid {\n    externalNativeBuild { cmake { buildStagingDirectory file('C:/tq') } }");
    }
    const start = source.indexOf("buildTypes {");
    if (start < 0) throw Error("Android build types were not found.");
    const before = source.slice(0, start);
    let after = source.slice(start);
    if (!after.includes('applicationIdSuffix ".qa"')) {
      if (!/\brelease\s*\{/.test(after)) throw Error("Android release build type was not found.");
      after = after.replace(/\brelease\s*\{/, 'release {\n            applicationIdSuffix ".qa"');
    }
    mod.modResults.contents = before + after;
    return mod;
  });
};
