const packageJson = require("./package.json");

const feedUrl = process.env.SHADOW_UPDATE_URL;
const config = { ...packageJson.build };

if (feedUrl) {
  config.publish = [
    {
      provider: "generic",
      url: feedUrl
    }
  ];
} else if (process.env.GITHUB_REPOSITORY) {
  const [owner, repo] = process.env.GITHUB_REPOSITORY.split("/");
  if (!owner || !repo) {
    throw new Error("GITHUB_REPOSITORY musi mieć format właściciel/repozytorium.");
  }
  config.publish = [
    {
      provider: "github",
      owner,
      repo,
      releaseType: "draft"
    }
  ];
}

module.exports = config;
