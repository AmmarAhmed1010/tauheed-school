// Copy this file to the root of a temporary mobile build directory only.
module.exports = ({ config }) => {
  if (process.env.TAUHEED_QA_BUILD !== "1") throw Error("QA build flag required.");
  return {
    ...config,
    name: "Tauheed School QA",
    plugins: [...(config.plugins || []), "./qa/android-test-plugin.cjs"],
  };
};
