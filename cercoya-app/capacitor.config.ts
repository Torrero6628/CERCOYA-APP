import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "es.taxiya.app",
  appName: "TAXIYA-APP",
  webDir: "mobile-shell",
  server: {
    url: "https://taxiya-app-git-security-http-only-a-b6e6a2-mundocarsexport-9725.vercel.app",
    cleartext: false,
    androidScheme: "https",
  },
  android: {
    allowMixedContent: false,
  },
};

export default config;
