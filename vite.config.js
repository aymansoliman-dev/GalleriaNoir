import { defineConfig } from "vite";

export default defineConfig({
  build: {
    target: ["es2019", "safari13"],
    cssTarget: "safari13",
  },
  server: {
    host: true,
    // The sandbox preview proxies requests from a generated hostname.
    allowedHosts: true,
  },
});
