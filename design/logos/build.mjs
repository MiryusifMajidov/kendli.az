// Builds every logo candidate (SVG) and one PNG contact sheet. Run: node design/logos/build.mjs
import { writeFileSync } from "node:fs";
import sharp from "sharp";
const out = new URL("./", import.meta.url);
const G = "#0f4a35", W = "#ffc52e", R = "#e2492f", P = "#fbfaf4", K = "#0e1f17";

// Own lettering: x-height 100..220, centre 160, stroke 24, ascender 46. Each glyph: [advance, draw(x, colour, accent)].
const st = (d, c, cap = "round") => `<path d="${d}" fill="none" stroke="${c}" stroke-width="24" stroke-linecap="${cap}" stroke-linejoin="round"/>`;
const dot = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const L = {
  s: [98, (x, c) => st(`M${x+74} 130C${x+68} 117 ${x+58} 112 ${x+45} 112C${x+27} 112 ${x+15} 121 ${x+15} 135C${x+15} 151 ${x+29} 156 ${x+45} 160C${x+63} 164 ${x+77} 169 ${x+77} 185C${x+77} 200 ${x+63} 208 ${x+45} 208C${x+30} 208 ${x+18} 202 ${x+12} 189`, c)],
  i: [48, (x, c, a) => st(`M${x+16} 114V208`, c) + dot(x+16, 66, 18, a)],
  ft: [156, (x, c) => st(`M${x+34} 208V90C${x+34} 68 ${x+46} 58 ${x+66} 58M${x+12} 114H${x+136}M${x+102} 76V180C${x+102} 199 ${x+112} 208 ${x+136} 208`, c)],
  ə: [126, (x, c) => st(`M${x+108} 160H${x+12}A48 48 0 1 0 ${x+22} 130`, c)],
  l: [50, (x, c) => st(`M${x+16} 58V208`, c)],
  b: [128, (x, c) => st(`M${x+16} 58V208`, c) + `<circle cx="${x+64}" cy="160" r="48" fill="none" stroke="${c}" stroke-width="24"/>`],
  r: [80, (x, c) => st(`M${x+16} 114V208M${x+16} 164C${x+16} 131 ${x+34} 113 ${x+66} 114`, c)],
  y: [116, (x, c) => st(`M${x+14} 114V166C${x+14} 192 ${x+30} 208 ${x+54} 208C${x+78} 208 ${x+94} 192 ${x+94} 166M${x+94} 114V218C${x+94} 242 ${x+78} 256 ${x+54} 256C${x+40} 256 ${x+30} 252 ${x+22} 245`, c)],
  a: [130, (x, c) => `<circle cx="${x+60}" cy="160" r="48" fill="none" stroke="${c}" stroke-width="24"/>` + st(`M${x+108} 114V208`, c)],
  "!": [40, (x, c, a) => st(`M${x+16} 58V158`, a) + dot(x+16, 205, 15, a)],
  " ": [44, () => ""], gap: [16, () => ""],
};
const word = (keys, x, c, a = c) => { let s = ""; for (const k of keys) { s += L[k][1](x, c, a); x += L[k][0]; } return [s, x]; };
const SIFTE = ["s", "i", "ft", "ə"], ELBIR = ["ə", "l", "b", "i", "r"];

// Marks, each drawn in a 200x200 box.
const M = {
  // S as a winding furrow, the first coin (or the sun) resting at its end
  coin: (c, a) => `<path d="M128 64C118 49 104 43 87 43C61 43 44 56 44 75C44 97 65 103 91 109C119 115 138 123 138 145C138 166 118 178 91 178C68 178 50 169 41 151" fill="none" stroke="${c}" stroke-width="31" stroke-linecap="round"/>${dot(163, 31, 19, a)}`,
  // Rooster: first voice of the morning
  rooster: (c, a, r, eye) => `${dot(66, 46, 16, r)}${dot(92, 30, 20, r)}${dot(120, 40, 16, r)}<path d="M144 68L188 86L144 104Z" fill="${a}" stroke="${a}" stroke-width="6" stroke-linejoin="round"/><path d="M96 40C126 40 148 60 148 88C148 104 146 112 150 122C156 136 164 146 164 162C164 172 160 180 154 186A17 17 0 0 1 122 186A17 17 0 0 1 90 186A17 17 0 0 1 58 186A17 17 0 0 1 26 186C38 164 46 136 46 90C46 60 68 40 96 40Z" fill="${c}"/><path d="M146 106C164 110 172 128 164 139C156 149 142 144 140 131C139 122 142 113 146 106Z" fill="${r}"/><circle cx="112" cy="80" r="11" fill="${eye}"/>`,
  // Two neighbours arm in arm
  arms: (c, a) => `<mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="200"><rect width="200" height="200" fill="#fff"/><path d="M84 178V124A40 40 0 0 1 164 124V178" fill="none" stroke="#000" stroke-width="37"/></mask>${dot(76, 42, 21, c)}${dot(124, 42, 21, a)}<g fill="none" stroke-width="23" stroke-linecap="round"><path d="M36 174V124A40 40 0 0 1 116 124V174" stroke="${c}" mask="url(#m)"/><path d="M84 174V124A40 40 0 0 1 164 124V174" stroke="${a}"/></g>`,
  // One ear, many grains
  ear: (c, a) => { const g = (y, s) => `<path d="M100 ${y+34}C${100+s*4} ${y+8} ${100+s*22} ${y-6} ${100+s*52} ${y-10}C${100+s*52} ${y+20} ${100+s*34} ${y+36} 100 ${y+34}Z" fill="${s < 0 ? c : a}"/>`; return `<path d="M100 14C116 30 116 48 100 64C84 48 84 30 100 14Z" fill="${a}"/>${[66, 102, 138].map(y => g(y, -1) + g(y, 1)).join("")}<path d="M100 168V190" stroke="${c}" stroke-width="13" stroke-linecap="round"/>`; },
};
const svg = (w, h, body, bg) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${bg ? `<rect width="${w}" height="${h}" fill="${bg}"/>` : ""}${body}</svg>`;
const at = (x, y, s, b) => `<g transform="translate(${x} ${y}) scale(${s})">${b}</g>`;
const icon = (bg, body) => svg(200, 200, `<rect width="200" height="200" rx="46" fill="${bg}"/>${body}`);
const lock = (mark, keys, c, a) => { const [w, x] = word(keys, 250, c, a); return svg(x + 12, 280, at(14, 42, 1, mark) + w); };
const bubble = (bg, c, a) => { const [w, x] = word(["y", "a", " ", ...SIFTE, "gap", "!"], 62, c, a); return svg(x + 56, 350, `<path d="M56 10H${x-6}Q${x+44} 10 ${x+44} 60V240Q${x+44} 290 ${x-6} 290H150L92 338V290H56Q8 290 8 240V60Q8 10 56 10Z" fill="${bg}"/>${w}`); };
const el1 = (c, a) => svg(276, 200, at(0, -34, 1, word(["ə", "l"], 10, c)[0]) + `<path d="M240 24V174" stroke="${c}" stroke-width="24" stroke-linecap="round"/><path d="M236 14C206 14 184 34 184 66C212 68 236 50 236 14Z" fill="${a}" stroke="${a}" stroke-width="6" stroke-linejoin="round"/>`);

const F = {
  "siftə-1-ilk-qazanc": { full: (c, a) => { const [w, x] = word(SIFTE, 8, c, a); return svg(x, 250, w); }, icon: icon(G, at(12, 6, .86, M.coin(P, W))) },
  "siftə-2-xoruz": { full: (c, a) => lock(M.rooster(c, a, R, c === P ? G : P), SIFTE, c, a), icon: icon(W, at(18, 16, .84, M.rooster(G, "#fff", R, P))) },
  "siftə-3-ya-siftə": { full: (c, a) => c === P ? bubble(W, G, R) : bubble(G, P, W), icon: icon(G, `<path d="M52 34H148Q172 34 172 58V122Q172 146 148 146H92L58 174V146H52Q28 146 28 122V58Q28 34 52 34Z" fill="${W}"/>` + at(50, -7, .8, L["ə"][1](2, G).replace("", "")).replace("scale(0.8)", "scale(0.62)").replace("translate(50 -7)", "translate(62 -9)")) },
  "əlbir-1-qol-qola": { full: (c, a) => lock(M.arms(c, a), ELBIR, c, a), icon: icon(G, at(14, 14, .86, M.arms(P, W))) },
  "əlbir-2-bir-sünbül": { full: (c, a) => lock(M.ear(c, a), ELBIR, c, a), icon: icon(G, at(12, 10, .88, M.ear(P, W))) },
  "əlbir-3-əl1": { full: el1, icon: icon(W, at(27, 47, .53, el1(G, P).replace(/<\/?svg[^>]*>/g, ""))) },
};
const comps = [], CW = 1000, RH = 330; let i = 0;
for (const [n, f] of Object.entries(F)) {
  const light = f.full(G, W), dark = f.full(P, W), ascii = n.replaceAll("ə", "e").replaceAll("ü", "u");
  writeFileSync(new URL(`${ascii}.svg`, out), light); writeFileSync(new URL(`${ascii}-tund.svg`, out), dark); writeFileSync(new URL(`${ascii}-ikon.svg`, out), f.icon);
  const y = i++ * RH, fit = async (s, w, h) => sharp(Buffer.from(s), { density: 200 }).resize(w, h, { fit: "contain", background: "#0000" }).png().toBuffer();
  comps.push({ input: { create: { width: 560, height: RH, channels: 4, background: G } }, left: 1000, top: y },
    { input: await fit(light, 560, 200), left: 40, top: y + 65 }, { input: await fit(dark, 460, 170), left: 1050, top: y + 80 },
    { input: await fit(f.icon, 200, 200), left: 660, top: y + 65 }, { input: await fit(f.icon, 48, 48), left: 890, top: y + 90 }, { input: await fit(f.icon, 24, 24), left: 902, top: y + 170 });
}
await sharp({ create: { width: 1560, height: i * RH, channels: 4, background: P } }).composite(comps).png().toFile(process.argv[2] ?? "sheet.png");

// Choice sheet for the owner
const T = {
  "siftə-1-ilk-qazanc": ["İlk qazanc", "i hərfinin nöqtəsi günün ilk qəpiyi, həm də doğan günəşdir. Ən sadə və ən uzunömürlü variant."],
  "siftə-2-xoruz": ["Xoruz", "Səhəri xoruz açır, günü siftə. Uzaqdan tanınır, maskot kimi reklamda danışa bilər."],
  "siftə-3-ya-siftə": ["Ya Siftə!", "Şüarın özü loqodur: satıcının bazardakı səsi. Tətbiqdəki yazışmaya da işarə edir."],
  "əlbir-1-qol-qola": ["Qol-qola", "İki qonşu qol-qola durub: biri satır, biri alır, ikisi də qazanır."],
  "əlbir-2-bir-sünbül": ["Bir sünbül", "Bir saplaqda çox dən: el birliyi. Kənd mövzusu dərhal oxunur."],
  "əlbir-3-əl1": ["Əl1", "“Əl” və “bir” rəqəmi. Layihədəki indiki el1 loqosunun düzgün ə ilə yenilənmiş forması."],
};
const card = ([n, f]) => `<article><div class="pair"><div class="l">${f.full(G, W)}</div><div class="d">${f.full(P, W)}</div></div><div class="info"><div class="icons"><i style="width:84px">${f.icon}</i><i style="width:44px">${f.icon}</i><i style="width:22px">${f.icon}</i></div><div><h3>${n.split("-")[1]}. ${T[n][0]}</h3><p>${T[n][1]}</p></div></div></article>`;
const all = Object.entries(F), sec = (t, p) => `<section><h2>${t}</h2><div class="grid">${all.filter(([n]) => n.startsWith(p)).map(card).join("")}</div></section>`;
writeFileSync(new URL("secim.html", out), `<!doctype html><html lang="az"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Loqo seçimi: Siftə və Əlbir</title><style>
*{box-sizing:border-box}body{margin:0;background:${P};color:${K};font:17px/1.5 Onest,"Segoe UI",system-ui,sans-serif;padding:40px clamp(16px,4vw,56px)}h1{font-size:30px;margin:0 0 32px;letter-spacing:-.01em}h2{font-size:24px;margin:0 0 16px}section{margin-bottom:56px}
.grid{display:grid;gap:40px}.pair{display:grid;grid-template-columns:1fr 1fr;border-radius:14px;overflow:hidden;border:1px solid #dde3da}.pair>div{height:240px;display:grid;place-items:center;padding:28px}.pair svg{width:100%;height:100%;max-height:150px}.l{background:#fff}.d{background:${G}}
.info{display:flex;gap:28px;align-items:center;margin-top:16px;flex-wrap:wrap}.info>div:last-child{flex:1;min-width:260px}.icons{display:flex;gap:14px;align-items:flex-end}.icons i{display:block}.icons svg{display:block;width:100%}h3{margin:0;font-size:19px}p{margin:2px 0 0;max-width:62ch;color:#35463d}
@media(max-width:640px){.pair{grid-template-columns:1fr}.pair>div{height:170px}}</style><h1>Loqo seçimi</h1>${sec("Siftə", "siftə")}${sec("Əlbir", "əlbir")}</html>`);
