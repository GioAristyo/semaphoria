// Inferensi classifier dari JSON hasil src/semaphore/export.py (cermin predict_json).
// x = (f - mean) / scale; tiap layer h = act(h·W + b); output softmax.

export class Classifier {
  constructor(json) {
    this.classes = json.classes;
    this.featureNames = json.feature_names;
    this.mean = json.scaler.mean;
    this.scale = json.scaler.scale;
    this.layers = json.layers;
    this.meta = json.meta ?? {};
  }

  static async load(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Gagal memuat model ${url} (${res.status})`);
    return new Classifier(await res.json());
  }

  predictProba(features) {
    let h = features.map((v, i) => (v - this.mean[i]) / this.scale[i]);
    for (const { W, b, activation } of this.layers) {
      const out = b.slice();
      for (let i = 0; i < h.length; i++) {
        const hi = h[i], row = W[i];
        for (let j = 0; j < out.length; j++) out[j] += hi * row[j];
      }
      h = activate(out, activation);
    }
    return h;
  }
}

function activate(z, act) {
  if (act === "relu") return z.map((v) => Math.max(0, v));
  if (act === "tanh") return z.map(Math.tanh);
  if (act === "logistic") return z.map((v) => 1 / (1 + Math.exp(-v)));
  if (act === "softmax") {
    const m = Math.max(...z);
    const e = z.map((v) => Math.exp(v - m));
    const s = e.reduce((a, b) => a + b, 0);
    return e.map((v) => v / s);
  }
  return z;
}
