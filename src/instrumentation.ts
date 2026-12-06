// Runs once when the server starts: creates the database tables, so a fresh
// install works without a separate migration step.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // `next build` loads this too, without a database to talk to.
  if (process.env.NEXT_PHASE === "phase-production-build") return;

  const { ensureSchema } = await import("./lib/db");
  for (let attempt = 1; ; attempt++) {
    try {
      await ensureSchema();
      return;
    } catch (error) {
      // The database container may still be starting.
      if (attempt >= 15) throw error;
      console.warn(`Database not ready (attempt ${attempt}), retrying in 2s…`);
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
}
