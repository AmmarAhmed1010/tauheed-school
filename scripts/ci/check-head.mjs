import { requireSha } from "./release-utils.mjs";

const { GITHUB_REPOSITORY, GITHUB_TOKEN, RELEASE_SHA, GITHUB_REF } = process.env;
requireSha(RELEASE_SHA);
if (GITHUB_REF !== "refs/heads/main" || !/^[\w.-]+\/[\w.-]+$/.test(GITHUB_REPOSITORY || "") || !GITHUB_TOKEN) {
  throw new Error("Releases require the main branch and GitHub read access");
}
const response = await fetch("https://api.github.com/repos/" + GITHUB_REPOSITORY + "/git/ref/heads/main", {
  headers: { Authorization: "Bearer " + GITHUB_TOKEN, Accept: "application/vnd.github+json" },
  redirect: "error",
  signal: AbortSignal.timeout(20000),
});
if (!response.ok) throw new Error("Cannot verify main branch head, HTTP " + response.status);
const ref = await response.json();
if (ref.object?.sha !== RELEASE_SHA) throw new Error("A newer commit is on main. Release the latest commit.");
console.log("Release commit is the current main branch head");
