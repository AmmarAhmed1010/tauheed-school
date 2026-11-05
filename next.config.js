/** @type {import('next').NextConfig} */
const path = require("path");
const nextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  outputFileTracingRoot: path.join(__dirname),
  allowedDevOrigins: ["127.0.0.1"],
};
module.exports = nextConfig;
