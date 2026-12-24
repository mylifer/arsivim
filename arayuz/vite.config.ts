import { copyFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"

// Çıktı eklentinin içine, eklenti/ui klasörüne yazılır. eklenti/app.html oradaki iki dosyayı yükler.
export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss(), {
    // Sokak haritasının kitaplığı büyük olduğundan yalnızca harita açılınca yüklenir.
    name: "harita-kitapligi",
    closeBundle() { for (const f of ["maplibre-gl.mjs", "maplibre-gl-worker.mjs"]) copyFileSync(`node_modules/maplibre-gl/dist/${f}`, `../eklenti/ui/harita/${f}`) },
  }],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  build: {
    outDir: "../eklenti/ui",
    emptyOutDir: true,
    target: "firefox142",
    modulePreload: false,
    assetsInlineLimit: 0,
    rollupOptions: {
      input: "src/main.tsx",
      output: { entryFileNames: "app.js", codeSplitting: false, assetFileNames: a => (a.names[0]?.endsWith(".css") ? "app.css" : "[name][extname]") },
    },
  },
})
