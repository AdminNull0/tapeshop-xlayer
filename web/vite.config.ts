import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@tapeshop/compiler": path.resolve(
        __dirname,
        "../packages/tapeshop-compiler/src/index.ts"
      ),
    },
  },
  build: {
    outDir: "dist",
    sourcemap: false,
  },
});
