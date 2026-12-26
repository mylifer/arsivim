"""Resim tanımanın sözlüğünü üretir: eklenti/gorme.bin ve eklenti/gorme-soz.js.
sozluk.txt: Türkçe ad | kategori | modele sorulan İngilizce karşılıkları.
Kullanım: python veri.py <model klasörü> <olağan fotoğrafların vektörleri.npy>
Model: onnx-community/siglip2-base-patch16-224-ONNX (Apache-2.0), text_model_quantized.onnx ve tokenizer.json.
Olağan fotoğraflar: COCO val2017'nin ilk 600 resmi. Her sözün bu resimlerdeki ortalaması ve yayılımı, "her resme uyan" sözleri elemek için saklanır."""
import json, re, sys
import numpy as np, onnxruntime as ort
from tokenizers import Tokenizer
at, usual = sys.argv[1], np.load(sys.argv[2])
rows = [l.rstrip("\n").split("|") for l in open("sozluk.txt", encoding="utf-8") if l.strip()]
tok, net = Tokenizer.from_file(at + "/tokenizer.json"), ort.InferenceSession(at + "/text_model_quantized.onnx")
PLAIN = re.compile("screenshot|text|meme|photo|painting|drawing|illustration|poster|quote|cover|logo|map|chart|calligraphy")
ids, own = [], []
for k, r in enumerate(rows):
    for w in r[2:]:
        e = tok.encode(f"{w}." if PLAIN.search(w) else f"this is a photo of {w}.", add_special_tokens=False).ids[:63] + [1]
        ids.append(e + [0] * (64 - len(e))); own.append(k)
v = np.concatenate([net.run(["pooler_output"], {"input_ids": np.array(ids[a:a + 32], dtype=np.int64)})[0] for a in range(0, len(ids), 32)])
v /= np.linalg.norm(v, axis=1, keepdims=True)
scale = np.abs(v).max(1, keepdims=True) / 127
q = np.round(v / scale).astype(np.int8)
q.tofile("../../eklenti/gorme.bin")
s = usual @ (q / np.linalg.norm(q, axis=1, keepdims=True)).T
own = np.array(own); s = np.stack([s[:, own == k].max(1) for k in range(len(rows))], 1)
out = [[r[0], r[1], int((own == k).sum()), round(float(s[:, k].mean()), 4), round(float(s[:, k].std()), 4)] for k, r in enumerate(rows)]
open("../../eklenti/gorme-soz.js", "w", encoding="utf-8").write(
    '"use strict";\n/* arayuz/gorme/veri.py üretir. Resimde aranan şeyler: [ad, kategori, gorme.bin içindeki satır sayısı, olağan resimlerdeki ortalama, yayılım] */\n'
    "const SEEN_WORDS = [\n" + "".join("  " + json.dumps(o, ensure_ascii=False) + ",\n" for o in out) + "];\n")
print(len(rows), q.shape)
