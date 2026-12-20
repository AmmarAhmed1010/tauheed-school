export const liveOrigins = [
  "https://tauheed-school.vercel.app",
  "https://school-demo-olive.vercel.app",
];

export function requireSha(value) {
  if (!/^[a-f0-9]{40}$/.test(value || "")) throw new Error("Invalid commit SHA");
  return value;
}

export function deploymentOrigin(value) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password || url.port ||
      url.pathname !== "/" || url.search || url.hash ||
      (value !== url.origin && value !== url.origin + "/") ||
      !/^[a-z0-9-]+\.vercel\.app$/.test(url.hostname)) {
    throw new Error("Expected a Vercel HTTPS deployment origin");
  }
  return url.origin;
}

export function smokeOrigin(value, kind) {
  const origin = deploymentOrigin(value);
  if (kind === "live" && !liveOrigins.includes(origin)) {
    throw new Error("Unexpected production origin");
  }
  if (!["stage", "live"].includes(kind)) throw new Error("Invalid smoke test kind");
  return origin;
}

export function validateDeployment(deployment, projectId, releaseSha) {
  if (!/^prj_[A-Za-z0-9]+$/.test(projectId || "")) throw new Error("Invalid project ID");
  const actualProject = deployment.projectId || deployment.project?.id;
  if (actualProject !== projectId) throw new Error("Deployment belongs to another project");
  if (deployment.target !== "production" || deployment.readyState !== "READY") {
    throw new Error("Deployment is not a ready production build");
  }
  if (releaseSha && deployment.meta?.releaseSha !== requireSha(releaseSha)) {
    throw new Error("Deployment commit metadata does not match");
  }
}
