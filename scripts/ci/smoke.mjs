import { requireSha, smokeOrigin } from "./release-utils.mjs";

const { DEPLOYMENT_URL, RELEASE_SHA, SMOKE_KIND,
  ACTIONS_ID_TOKEN_REQUEST_URL, ACTIONS_ID_TOKEN_REQUEST_TOKEN } = process.env;
const origin = smokeOrigin(DEPLOYMENT_URL, SMOKE_KIND);
requireSha(RELEASE_SHA);
const headers = {};
if (SMOKE_KIND === "stage") {
  if (!ACTIONS_ID_TOKEN_REQUEST_URL || !ACTIONS_ID_TOKEN_REQUEST_TOKEN) {
    throw new Error("Staging checks require GitHub Actions OIDC credentials");
  }
  const response = await fetch(ACTIONS_ID_TOKEN_REQUEST_URL, {
    headers: { Authorization: `Bearer ${ACTIONS_ID_TOKEN_REQUEST_TOKEN}` },
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`GitHub OIDC request failed with HTTP ${response.status}`);
  const { value: token } = await response.json();
  if (typeof token !== "string" || !token) throw new Error("GitHub OIDC response did not contain a token");
  headers["x-vercel-trusted-oidc-idp-token"] = token;
}

for (let attempt = 1; attempt <= 6; attempt++) {
  try {
    const response = await fetch(origin + "/api/health", {
      headers,
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (response.ok) {
      const body = await response.json();
      if (body.status === "ok" && body.release === RELEASE_SHA) {
        const session = await fetch(origin + "/api/school/session", {
          headers,
          redirect: "error",
          cache: "no-store",
          signal: AbortSignal.timeout(10000),
        });
        if (session.ok) {
          const info = await session.json();
          if (info.configured === true && info.account === null) {
            console.log("Release and session checks passed for", origin);
            process.exit(0);
          }
        }
      }
    }
  } catch {
    // Retry without logging headers or response bodies.
  }
  if (attempt < 6) await new Promise(resolve => setTimeout(resolve, 5000));
}
throw new Error("Health check failed or returned a different release");
