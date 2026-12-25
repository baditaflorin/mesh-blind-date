import { createMeshConfig } from "@baditaflorin/mesh-common";

export const config = createMeshConfig({
  appName: "mesh-blind-date",
  description: "Fill in a profile, tap like or pass, and see only the likes that go both ways",
  accentHex: "#f472b6",
  version: __APP_VERSION__,
  commit: __GIT_COMMIT__,
});
