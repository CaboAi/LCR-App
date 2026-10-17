# Legacy combined hosted link/push setup is intentionally disabled.
# Use npm run supabase:link for an explicit link-only action.
# Review docs/rollout-preflight.md and docs/demo-schema-reconciliation.md
# before preparing any hosted schema rollout. Local replay is a separate workflow.
# Refuse before reading .env, linking a project, or spawning any CLI command.
Write-Error "Automatic Supabase setup/push is disabled. Use npm run supabase:link to link only, and follow docs/rollout-preflight.md for reviewed hosted rollout."
exit 1
