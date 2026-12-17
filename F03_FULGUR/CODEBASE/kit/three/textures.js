// procedural canvas textures (deterministic): ground surfaces, signs, banners, awnings, bibs
import { cnv, rng } from "./lib.js";

const R = rng(11);
function noise(g, w, h, base, vari, n = 9000, size = [1, 3]) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    const l = R(-vari, vari);
    g.fillStyle = l > 0 ? `rgba(255,255,255,${l / 100})` : `rgba(0,0,0,${-l / 100})`;
    const s = R(size[0], size[1]);
    g.fillRect(R(0, w), R(0, h), s, s);
  }
}

export const asphalt = () => cnv(1024, 1024, (g, w, h) => {
  noise(g, w, h, "#55585e", 22, 60000, [1, 3]);
  for (let i = 0; i < 1400; i++) { g.fillStyle = R() < 0.5 ? "#7a7d83" : "#3c3e43"; g.fillRect(R(0, w), R(0, h), 2, 2); }
  g.strokeStyle = "rgba(20,20,24,0.35)"; g.lineWidth = 2;                 // tar-sealed cracks
  for (let i = 0; i < 7; i++) { g.beginPath(); let x = R(0, w), y = R(0, h); g.moveTo(x, y);
    for (let k = 0; k < 8; k++) { x += R(-40, 40); y += R(-40, 40); g.lineTo(x, y); } g.stroke(); }
});
export const rubber = () => cnv(1024, 1024, (g, w, h) => {
  noise(g, w, h, "#c9472f", 16, 90000, [1, 2]);
  for (let i = 0; i < 3000; i++) { g.fillStyle = R() < 0.5 ? "#e0654a" : "#9e3322"; g.fillRect(R(0, w), R(0, h), 2, 2); }
});
// square concrete pavers with grout and colour variation: 4 x 4 slabs per tile
export const pavers = () => cnv(1024, 1024, (g, w, h) => {
  g.fillStyle = "#8f8a82"; g.fillRect(0, 0, w, h);
  const n = 4, s = w / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const v = R(-10, 10);
    g.fillStyle = `rgb(${206 + v},${200 + v},${190 + v})`;
    g.fillRect(i * s + 5, j * s + 5, s - 10, s - 10);
    for (let k = 0; k < 900; k++) { const l = R(-12, 12); g.fillStyle = l > 0 ? `rgba(255,255,255,${l / 100})` : `rgba(0,0,0,${-l / 100})`; g.fillRect(i * s + 5 + R(0, s - 10), j * s + 5 + R(0, s - 10), 2, 2); }
    g.fillStyle = "rgba(0,0,0,0.06)"; g.fillRect(i * s + 5, j * s + s - 14, s - 10, 9);   // worn edge
  }
});
export const plazaTiles = () => cnv(1024, 1024, (g, w, h) => {
  g.fillStyle = "#9a8f80"; g.fillRect(0, 0, w, h);
  const s = w / 8;
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
    const warm = (i + j) % 2 === 0, v = R(-8, 8);
    g.fillStyle = warm ? `rgb(${214 + v},${190 + v},${160 + v})` : `rgb(${190 + v},${176 + v},${160 + v})`;
    g.fillRect(i * s + 3, j * s + 3, s - 6, s - 6);
  }
});
export const grass = () => cnv(1024, 1024, (g, w, h) => {
  noise(g, w, h, "#5aa83c", 18, 70000, [1, 3]);
  for (let i = 0; i < 6000; i++) { g.fillStyle = R() < 0.5 ? "#6fc14a" : "#3f8a2c"; g.fillRect(R(0, w), R(0, h), 2, 5); }
});
export const roofTiles = (col = "#8a3b2a") => cnv(512, 512, (g, w, h) => {
  g.fillStyle = col; g.fillRect(0, 0, w, h);
  for (let r = 0; r < 8; r++) for (let c = 0; c < 9; c++) {
    const x = c * 64 - (r % 2) * 32, y = r * 64, v = R(-14, 14);
    g.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${Math.abs(v) / 100})`;
    g.beginPath(); g.roundRect(x + 2, y + 2, 60, 60, [0, 0, 22, 22]); g.fill();
    g.fillStyle = "rgba(0,0,0,0.25)"; g.fillRect(x, y + 58, 64, 6);
  }
});
export const woodPlanks = (col = "#8b5a2b") => cnv(512, 512, (g, w, h) => {
  g.fillStyle = col; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 8; i++) {
    g.fillStyle = `rgba(0,0,0,${R(0.02, 0.12)})`; g.fillRect(0, i * 64, w, 64);
    g.fillStyle = "rgba(0,0,0,0.35)"; g.fillRect(0, i * 64, w, 3);
    for (let k = 0; k < 30; k++) { g.fillStyle = "rgba(60,30,10,0.12)"; g.fillRect(R(0, w), i * 64 + R(4, 60), R(40, 160), 1.5); }
  }
});

// ---------------------------------------------------------------- shop sign boards
export function signBoard(text, bg, fg, w = 1024, h = 192, icon) {
  return cnv(w, h, (g) => {
    const grd = g.createLinearGradient(0, 0, 0, h); grd.addColorStop(0, bg); grd.addColorStop(1, shade(bg, -0.18));
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.strokeStyle = fg; g.globalAlpha = 0.85; g.lineWidth = 6; g.strokeRect(14, 14, w - 28, h - 28); g.globalAlpha = 1;
    g.strokeStyle = shade(bg, -0.35); g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
    let fs = Math.min(h * 0.62, (w - 120) / (text.length * 0.66));
    g.font = `900 ${fs}px "Arial Black", Arial, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillStyle = "rgba(0,0,0,0.35)"; g.fillText(text, w / 2 + 4, h / 2 + 6);
    g.fillStyle = fg; g.fillText(text, w / 2, h / 2 + 2);
    if (icon) { g.font = `${h * 0.42}px "Segoe UI Emoji", sans-serif`; g.fillText(icon, 64, h / 2 + 4); g.fillText(icon, w - 64, h / 2 + 4); }
  });
}
export function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, gg = (n >> 8) & 255, b = n & 255;
  const f = (c) => Math.max(0, Math.min(255, Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k)));
  return `rgb(${f(r)},${f(gg)},${f(b)})`;
}
// banner on the crowd barriers
export function banner(text, bg, fg = "#ffffff") {
  return cnv(1024, 256, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = "rgba(255,255,255,0.18)"; for (let i = -4; i < 20; i++) { g.beginPath(); g.moveTo(i * 90, h); g.lineTo(i * 90 + 60, h); g.lineTo(i * 90 + 160, 0); g.lineTo(i * 90 + 100, 0); g.fill(); }
    g.fillStyle = "rgba(0,0,0,0.25)"; g.fillRect(0, h - 18, w, 18); g.fillRect(0, 0, w, 10);
    g.font = `900 ${h * 0.52}px "Arial Black", Arial`; g.textAlign = "center"; g.textBaseline = "middle";
    g.lineWidth = 14; g.strokeStyle = "rgba(0,0,0,0.55)"; g.strokeText(text, w / 2, h / 2 + 4);
    g.fillStyle = fg; g.fillText(text, w / 2, h / 2 + 4);
    g.fillStyle = "#d8d8d8"; for (const x of [20, w - 20]) for (const y of [24, h - 30]) { g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); }
  });
}
// cardboard / poster signs the crowd holds
export function crowdSign(text, bg, fg) {
  return cnv(768, 384, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = shade(bg, -0.25); g.lineWidth = 16; g.strokeRect(8, 8, w - 16, h - 16);
    let fs = Math.min(h * 0.5, (w - 60) / (text.length * 0.62));
    g.font = `900 ${fs}px "Arial Black", Arial`; g.textAlign = "center"; g.textBaseline = "middle";
    g.save(); g.translate(w / 2, h / 2); g.rotate(-0.04);
    g.fillStyle = fg; g.fillText(text, 0, 6); g.restore();
  });
}
export function bib(num, col) {
  return cnv(512, 384, (g, w, h) => {
    g.fillStyle = "#fbfbf6"; g.fillRect(0, 0, w, h);
    g.fillStyle = col; g.fillRect(0, 0, w, 64); g.fillRect(0, h - 40, w, 40);
    g.font = `900 40px "Arial Black", Arial`; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillStyle = "#ffffff"; g.fillText("BROTHER RACE", w / 2, 34);
    g.font = `900 250px "Arial Black", Arial`; g.fillStyle = col; g.fillText(num, w / 2, h / 2 + 20);
    g.fillStyle = "#b8b8b8"; for (const [x, y] of [[26, 88], [w - 26, 88], [26, h - 62], [w - 26, h - 62]]) { g.beginPath(); g.arc(x, y, 10, 0, 7); g.fill(); }
  });
}
// striped awning canvas with a scalloped valance (alpha)
export function awning(a, b, stripes = 8) {
  return cnv(512, 512, (g, w, h) => {
    const sw = w / stripes;
    for (let i = 0; i < stripes; i++) { g.fillStyle = i % 2 ? b : a; g.fillRect(i * sw, 0, sw, h); }
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "rgba(255,255,255,0.12)"); gr.addColorStop(1, "rgba(0,0,0,0.12)");
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
}
export function valance(a, b, stripes = 8) {
  return cnv(512, 96, (g, w, h) => {
    const sw = w / stripes;
    for (let i = 0; i < stripes; i++) {
      g.fillStyle = i % 2 ? b : a; g.beginPath(); g.moveTo(i * sw, 0); g.lineTo(i * sw + sw, 0); g.lineTo(i * sw + sw, h * 0.45);
      g.arc(i * sw + sw / 2, h * 0.45, sw / 2, 0, Math.PI); g.closePath(); g.fill();
    }
  });
}
export function clockFace() {
  return cnv(512, 512, (g, w, h) => {
    g.fillStyle = "#f7f1e3"; g.beginPath(); g.arc(256, 256, 250, 0, 7); g.fill();
    g.strokeStyle = "#2a2a2a"; g.lineWidth = 16; g.stroke();
    g.fillStyle = "#222"; g.font = "bold 54px Georgia"; g.textAlign = "center"; g.textBaseline = "middle";
    const RN = ["XII", "I", "II", "III", "IIII", "V", "VI", "VII", "VIII", "IX", "X", "XI"];
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.fillText(RN[i], 256 + Math.sin(a) * 190, 256 - Math.cos(a) * 190); }
    g.lineCap = "round";
    g.lineWidth = 16; g.beginPath(); g.moveTo(256, 256); g.lineTo(256 + 110 * Math.sin(5.2), 256 - 110 * Math.cos(5.2)); g.stroke();
    g.lineWidth = 10; g.beginPath(); g.moveTo(256, 256); g.lineTo(256, 256 - 170); g.stroke();
  });
}
export function scoreboard(text) {
  return cnv(512, 160, (g, w, h) => {
    g.fillStyle = "#101010"; g.fillRect(0, 0, w, h);
    g.font = `bold 118px "Consolas", monospace`; g.textAlign = "center"; g.textBaseline = "middle";
    g.shadowColor = "#ff3b2f"; g.shadowBlur = 18; g.fillStyle = "#ff4a3a"; g.fillText(text, w / 2, h / 2 + 4);
  });
}
// interior back wall of a shop: wallpaper + shelves are modelled, this is just the paper
export function wallpaper(c1, c2) {
  return cnv(256, 256, (g, w, h) => {
    g.fillStyle = c1; g.fillRect(0, 0, w, h);
    g.fillStyle = c2; for (let i = 0; i < 8; i++) g.fillRect(i * 32, 0, 12, h);
  });
}
export function curtain(col) {
  return cnv(256, 256, (g, w, h) => {
    g.fillStyle = col; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 16; i++) { const gr = g.createLinearGradient(i * 16, 0, i * 16 + 16, 0); gr.addColorStop(0, "rgba(0,0,0,0.22)"); gr.addColorStop(0.5, "rgba(255,255,255,0.15)"); gr.addColorStop(1, "rgba(0,0,0,0.22)"); g.fillStyle = gr; g.fillRect(i * 16, 0, 16, h); }
  });
}
export function poster(title, bg, fg, sub) {
  return cnv(256, 384, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = fg; g.font = `900 56px "Arial Black", Arial`; g.textAlign = "center";
    const words = title.split(" "); words.forEach((t, i) => g.fillText(t, w / 2, 90 + i * 62));
    if (sub) { g.font = "bold 28px Arial"; g.fillText(sub, w / 2, h - 40); }
    g.strokeStyle = fg; g.lineWidth = 8; g.strokeRect(12, 12, w - 24, h - 24);
  });
}
export function roofing(col) {
  return cnv(512, 512, (g, w, h) => {
    g.fillStyle = col; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 20000; i++) { const l = R(-14, 14); g.fillStyle = l > 0 ? `rgba(255,255,255,${l / 100})` : `rgba(0,0,0,${-l / 100})`; g.fillRect(R(0, w), R(0, h), 2, 2); }
    g.strokeStyle = "rgba(0,0,0,0.18)"; g.lineWidth = 3; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(0, i * 128 + 2); g.lineTo(w, i * 128 + 2); g.stroke(); }
  });
}
export function mural() {
  return cnv(1536, 640, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, "#4fb3e8"); gr.addColorStop(1, "#bfe9ff"); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = "#5ec44a"; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 20) g.lineTo(x, h * 0.72 - 60 * Math.sin(x / 210)); g.lineTo(w, h); g.fill();
    g.fillStyle = "#ffd23f"; g.beginPath(); g.arc(w * 0.85, h * 0.25, 70, 0, 7); g.fill();
    g.font = '900 150px "Arial Black", Arial'; g.textAlign = "center"; g.textBaseline = "middle";
    g.lineWidth = 22; g.strokeStyle = "#1b1b1b"; g.strokeText("BLOXVILLE", w / 2, h * 0.36); g.fillStyle = "#ffffff"; g.fillText("BLOXVILLE", w / 2, h * 0.36);
    g.font = '900 64px "Arial Black", Arial'; g.lineWidth = 12; g.strokeText("HOME OF THE BROTHER RACE", w / 2, h * 0.66); g.fillStyle = "#ffd23f"; g.fillText("HOME OF THE BROTHER RACE", w / 2, h * 0.66);
    g.strokeStyle = "#ffffff"; g.lineWidth = 14; g.strokeRect(10, 10, w - 20, h - 20);
  });
}
