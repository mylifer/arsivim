// Resimlerin içindeki yazıyı okuyan parçaları (Tesseract, Apache-2.0) eklentiye kopyalar. Hepsi eklentinin içindedir, internetten bir şey indirilmez.
import { copyFileSync, mkdirSync } from "node:fs"
const from = new URL("./node_modules/", import.meta.url), to = new URL("../eklenti/ui/okuma/", import.meta.url)
mkdirSync(to, { recursive: true })
for (const f of ["tesseract.js/dist/tesseract.min.js", "tesseract.js/dist/worker.min.js", "tesseract.js-core/tesseract-core-simd-lstm.js", "tesseract.js-core/tesseract-core-simd-lstm.wasm", "@tesseract.js-data/tur/4.0.0_best_int/tur.traineddata.gz"])
  copyFileSync(new URL(f, from), new URL(f.split("/").pop(), to))
