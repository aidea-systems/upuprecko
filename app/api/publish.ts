// Vercel function: POST /api/publish, header X-Refresh-Token, body { doc, baseSavedAt, project? }.
// Commits the ownership document to the project's file (app/data/ownership.json for Prečko) on main.
// All logic is in server/publish.ts.
import { createPublishHandler } from '../server/publish.js';

export const config = { maxDuration: 30 };

export default createPublishHandler(() => ({
  refreshToken: process.env.REFRESH_TOKEN,
  githubToken: process.env.GITHUB_TOKEN,
  githubRepo: process.env.GITHUB_REPO,
}));
