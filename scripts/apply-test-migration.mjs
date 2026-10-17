// Execute the exact migration source. Files with explicit transaction boundaries
// own their transaction; older files receive a transaction from the test runner.
export async function applyTestMigration(db, sql) {
  const begins = /^\s*BEGIN\s*;/i.test(sql);
  const commits = /\bCOMMIT\s*;\s*$/i.test(sql);
  if (begins !== commits) {
    throw new Error("Migration must have both outer BEGIN and COMMIT or neither");
  }
  try {
    if (!begins) await db.exec("BEGIN");
    await db.exec(sql);
    if (!begins) await db.exec("COMMIT");
  } catch (error) {
    await db.exec("ROLLBACK");
    throw error;
  }
}
