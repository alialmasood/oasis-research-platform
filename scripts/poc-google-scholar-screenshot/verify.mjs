/**
 * Opens a Scholar profile in a visible browser so a PERSON can complete Google's
 * security check. The session is kept in .browser-profile and reused by the platform.
 *
 *   npm run scholar:verify NpZtww0AAAAJ
 */
const user = process.argv[2]?.trim();
if (!/^[\w-]{12}$/.test(user ?? "")) {
  console.error("Usage: npm run scholar:verify <Scholar user id, 12 characters>");
  process.exit(1);
}
process.env.GS_POC_ALLOW_AUTOMATED = "1";
process.env.GS_POC_HEADLESS = "0";
process.argv = [...process.argv.slice(0, 2), "--user", user, "--headed", "--wait-human"];
await import("./pipeline.mjs");
