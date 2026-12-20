import { deploymentOrigin, requireSha, validateDeployment } from "./release-utils.mjs";

const { VERCEL_TOKEN, VERCEL_ORG_ID, VERCEL_PROJECT_ID, DEPLOYMENT_URL,
  DEPLOYMENT_ID, RELEASE_SHA, EXPECTED_PROJECT_NAME } = process.env;
const mode = process.argv[2];

if (!VERCEL_TOKEN || !/^team_[A-Za-z0-9]+$/.test(VERCEL_ORG_ID || "")) {
  throw new Error("Missing Vercel credentials or invalid team ID");
}
let identifier;
if (mode === "project") {
  if (!/^prj_[A-Za-z0-9]+$/.test(VERCEL_PROJECT_ID || "") ||
      !["tauheed-school", "school-demo"].includes(EXPECTED_PROJECT_NAME)) {
    throw new Error("Invalid project configuration");
  }
  identifier = VERCEL_PROJECT_ID;
} else if (mode === "stage") {
  identifier = new URL(deploymentOrigin(DEPLOYMENT_URL)).hostname;
  requireSha(RELEASE_SHA);
} else if (mode === "rollback") {
  if (!/^dpl_[A-Za-z0-9]+$/.test(DEPLOYMENT_ID || "")) throw new Error("Invalid deployment ID");
  identifier = DEPLOYMENT_ID;
} else {
  throw new Error("Unknown verification mode");
}

const endpoint = new URL(mode === "project"
  ? "https://api.vercel.com/v9/projects/" + encodeURIComponent(identifier)
  : "https://api.vercel.com/v13/deployments/" + encodeURIComponent(identifier));
endpoint.searchParams.set("teamId", VERCEL_ORG_ID);
const response = await fetch(endpoint, {
  headers: { Authorization: "Bearer " + VERCEL_TOKEN },
  redirect: "error",
  signal: AbortSignal.timeout(20000),
});
if (!response.ok) throw new Error("Vercel deployment lookup failed with HTTP " + response.status);
const deployment = await response.json();
if (mode === "project") {
  if (deployment.id !== VERCEL_PROJECT_ID || deployment.name !== EXPECTED_PROJECT_NAME) {
    throw new Error("Vercel project does not match the expected target");
  }
  console.log("Verified Vercel project", deployment.name);
  process.exit(0);
}
validateDeployment(deployment, VERCEL_PROJECT_ID, mode === "stage" ? RELEASE_SHA : undefined);
if (mode === "rollback" && deployment.readySubstate !== "PROMOTED") {
  throw new Error("Rollback requires a previously promoted production deployment");
}
console.log("Verified production deployment", deployment.id);
