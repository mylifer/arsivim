// Anlamına göre aramanın çalıştırıcısını (ONNX Runtime, MIT) ve kelime ayırıcısını (Hugging Face Tokenizers, Apache-2.0) eklentiye kopyalar.
import { copyFileSync, mkdirSync } from "node:fs"
const from = new URL("./node_modules/", import.meta.url), to = new URL("../eklenti/ui/anlam/", import.meta.url)
mkdirSync(to, { recursive: true })
for (const f of ["onnxruntime-web/dist/ort.wasm.min.mjs", "onnxruntime-web/dist/ort-wasm-simd-threaded.mjs", "onnxruntime-web/dist/ort-wasm-simd-threaded.wasm", "@huggingface/tokenizers/dist/tokenizers.min.mjs"])
  copyFileSync(new URL(f, from), new URL(f.split("/").pop(), to))
