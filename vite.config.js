import { defineConfig } from "vite";

export default defineConfig({
  server: {
    host: true,
    // The sandbox preview proxies requests from a generated hostname.
    allowedHosts: true,
  },
});
