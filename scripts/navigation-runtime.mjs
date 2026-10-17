import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export function buildNavigationRuntime({
  parserOnly = false,
  format = "cjs",
  globalName,
} = {}) {
  return build({
    absWorkingDir: root,
    stdin: {
      contents: `export { getStateFromPath } from "./node_modules/expo-router/build/fork/getStateFromPath.js";
        ${parserOnly ? "" : 'export { getPathFromState } from "./node_modules/expo-router/build/fork/getPathFromState.js";'}`,
      resolveDir: root,
    },
    bundle: true,
    platform: "browser",
    format,
    globalName,
    write: false,
    metafile: true,
    define: { "process.env.EXPO_BASE_URL": '""' },
  });
}
