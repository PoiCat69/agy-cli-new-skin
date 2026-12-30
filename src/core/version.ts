// version.ts
// Single source of truth for the agyui package version from package.json

import pkg from "../../package.json" with { type: "json" };

export const APP_VERSION: string = pkg.version;
