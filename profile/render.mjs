import { readFile, writeFile, mkdir } from 'node:fs/promises';
import sharp from 'sharp';
import * as icons from 'simple-icons';
import subsetFont from 'subset-font';

const dir = new URL('.', import.meta.url);
const cfg = JSON.parse(await readFile(new URL('config.json', dir)));

const THEMES = {
  dark: {
    bg: '#0E0A16', border: '#2A1D3E', text: '#F4EEFB', sub: '#A697BD', accent: '#A56BFF',
    sq: ['#1A1326', '#3B1F66', '#5E2FA8', '#8B3DFF', '#B98CFF'],
    face: ['#2E1A50', '#43237A', '#5A2D9E', '#7438C8', '#8B3DFF', '#AD78FF', '#C4A0FF'],
  },
  light: {
    bg: '#F8F4FC', border: '#E1D3F1', text: '#160B24', sub: '#67577A', accent: '#7425E0',
    sq: ['#EBE2F6', '#D9C2F5', '#B48AEF', '#8B3DFF', '#5B1FB3'],
    face: ['#24094A', '#3A1275', '#5219A6', '#6D24D4', '#8F4CF5', '#B68BF5', '#D5BCF7'],
  },
};

// ---------- dados ----------
function sample() {
  const weeks = [];
  const start = Date.UTC(2026, 0, 4);
  for (let w = 0; w < 53; w++) weeks.push([...Array(7)].map((_, d) => ({
    date: new Date(start + (w * 7 + d) * 864e5).toISOString().slice(0, 10), weekday: d,
    count: (w * 31 + d * 17) % 11 > 5 ? (w + d * 3) % 9 : 0,
  })));
  return { sample: true, commits: 320, prs: 24, issues: 9, stars: 3, repos: 18, followers: 1,
    languages: { Python: 50, TypeScript: 30, GDScript: 12, Dart: 8 },
    total: weeks.flat().reduce((n, d) => n + d.count, 0), weeks };
}
const data = await readFile(new URL('data/github.json', dir), 'utf8').then(JSON.parse, e => {
  if (e.code === 'ENOENT') return sample();
  throw e;
});

// ---------- utilidades ----------
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const fonts = Object.fromEntries(await Promise.all([400, 700].map(async w => [w,
  await readFile(new URL(`../node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-${w}-normal.woff2`, dir))])));
const round = n => Math.round(n * 100) / 100;
const rect = (x, y, w, h, fill, extra = '', r = Math.min(w, h) * 0.18) =>
  `<rect x="${round(x)}" y="${round(y)}" width="${round(w)}" height="${round(h)}" rx="${round(r)}" fill="${fill}"${extra}/>`;
const anim = (name, delay) => ` class="${name}" style="animation-delay:${round(delay)}s"`;

// Cada card: constrói, segura, apaga e recomeça (12s). O estado de repouso é o card pronto.
const CSS = `
.pop,.fade,.flip,.drop,.grow,.lit{transform-box:fill-box;transform-origin:center;animation-duration:12s;animation-iteration-count:infinite;animation-fill-mode:both;animation-timing-function:ease-out}
.pop{animation-name:pop}.fade{animation-name:fade}.flip{animation-name:flip}.drop{animation-name:drop}
.grow{animation-name:grow;transform-origin:top}.lit{animation-name:lit}
@keyframes pop{0%{opacity:0;transform:scale(0)}4%{opacity:1;transform:scale(1.15)}6%,86%{opacity:1;transform:scale(1)}91%,100%{opacity:0;transform:scale(0)}}
@keyframes fade{0%{opacity:0}5%,86%{opacity:1}91%,100%{opacity:0}}
@keyframes flip{0%{opacity:0;transform:scaleX(0)}6%,86%{opacity:1;transform:scaleX(1)}91%,100%{opacity:0;transform:scaleX(0)}}
@keyframes drop{0%{opacity:0;transform:translateY(-60px)}6%,86%{opacity:1;transform:none}91%,100%{opacity:0}}
@keyframes grow{0%{transform:scaleY(0)}28%,86%{transform:scaleY(1)}91%,100%{transform:scaleY(0)}}
@keyframes lit{0%{opacity:0;transform:scale(0)}3%{opacity:1;transform:scale(1.35)}6%,56%{opacity:1;transform:scale(1)}62%,100%{opacity:0}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;

async function card(file, theme, w, h, label, draw) {
  const t = THEMES[theme];
  const used = { 400: '', 700: '' };
  const text = (x, y, str, { size = 16, fill = t.text, bold = false, anchor = 'start', extra = '' } = {}) => {
    used[bold ? 700 : 400] += str;
    return `<text x="${round(x)}" y="${round(y)}" font-size="${size}" fill="${fill}" font-weight="${bold ? 700 : 400}" text-anchor="${anchor}" xml:space="preserve"${extra}>${esc(str)}</text>`;
  };
  const title = (name, cmd) => rect(36, 29, 12, 12, t.accent) + text(58, 41, name, { size: 20, bold: true }) +
    text(58 + name.length * 12 + 14, 41, cmd, { size: 14, fill: t.sub });
  const body = draw({ t, text, title });
  let faces = '';
  for (const weight of [400, 700]) {
    if (!used[weight]) continue;
    const sub = await subsetFont(fonts[weight], used[weight], { targetFormat: 'woff2' });
    faces += `@font-face{font-family:'JBM';font-weight:${weight};src:url(data:font/woff2;base64,${sub.toString('base64')}) format('woff2')}`;
  }
  await writeFile(new URL(`cards/${file}-${theme}.svg`, dir),
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">` +
    `<style>${faces}text{font-family:'JBM',monospace}${CSS}</style>` +
    rect(1, 1, w - 2, h - 2, t.bg, ` stroke="${t.border}" stroke-width="2"`, 16) + body + '</svg>\n');
}

// ---------- retrato ----------
const { data: px } = await sharp(new URL('avatar.png', dir).pathname)
  .extract({ left: 62, top: 14, width: 316, height: 316 }).resize(40, 40).ensureAlpha().raw()
  .toBuffer({ resolveWithObject: true });
const cells = [...Array(1600)].map((_, i) => {
  const [r, g, b, a] = px.subarray(i * 4, i * 4 + 4);
  return a < 128 ? null : 0.299 * r + 0.587 * g + 0.114 * b;
});
// contraste local: tira parte da luz "lavada" do flash e destaca olhos e boca
const flat = cells.map((v, i) => {
  if (v === null) return null;
  let sum = 0, n = 0;
  for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) {
    const X = i % 40 + x, Y = Math.floor(i / 40) + y;
    const o = X >= 0 && X < 40 && Y >= 0 && Y < 40 ? cells[Y * 40 + X] : null;
    if (o !== null) { sum += o; n++; }
  }
  return v - 0.5 * sum / n;
});
const sorted = flat.filter(v => v !== null).sort((a, b) => a - b);
const lo = sorted[Math.floor(sorted.length * 0.02)], hi = sorted[Math.floor(sorted.length * 0.98)];
const levels = flat.map(v => v === null ? null
  : Math.max(0, Math.min(1, (v - lo) / (hi - lo))));
// no escuro os tons claros são comprimidos para a testa não estourar
const shade = (v, theme) => Math.min(6, Math.floor(Math.pow(v, theme === 'dark' ? 1.2 : 0.85) * 7));

const GLYPHS = {
  A: '01110 10001 10001 11111 10001 10001 10001', B: '11110 10001 10001 11110 10001 10001 11110',
  C: '01110 10001 10000 10000 10000 10001 01110', D: '11110 10001 10001 10001 10001 10001 11110',
  E: '11111 10000 10000 11110 10000 10000 11111', F: '11111 10000 10000 11110 10000 10000 10000',
  G: '01110 10001 10000 10111 10001 10001 01110', H: '10001 10001 10001 11111 10001 10001 10001',
  I: '11111 00100 00100 00100 00100 00100 11111', J: '00111 00010 00010 00010 00010 10010 01100',
  K: '10001 10010 10100 11000 10100 10010 10001', L: '10000 10000 10000 10000 10000 10000 11111',
  M: '10001 11011 10101 10101 10001 10001 10001', N: '10001 11001 10101 10011 10001 10001 10001',
  O: '01110 10001 10001 10001 10001 10001 01110', P: '11110 10001 10001 11110 10000 10000 10000',
  Q: '01110 10001 10001 10001 10101 10010 01101', R: '11110 10001 10001 11110 10100 10010 10001',
  S: '01111 10000 10000 01110 00001 00001 11110', T: '11111 00100 00100 00100 00100 00100 00100',
  U: '10001 10001 10001 10001 10001 10001 01110', V: '10001 10001 10001 10001 10001 01010 00100',
  W: '10001 10001 10001 10101 10101 11011 10001', X: '10001 10001 01010 00100 01010 10001 10001',
  Y: '10001 10001 01010 00100 00100 00100 00100', Z: '11111 00001 00010 00100 01000 10000 11111',
  ' ': '00000 00000 00000 00000 00000 00000 00000',
};

const header = theme => card('header', theme, 1280, 420, `${cfg.name}: ${cfg.role}`, ({ t, text }) => {
  let s = '';
  levels.forEach((lv, i) => {
    const x = i % 40, y = Math.floor(i / 40);
    s += rect(40 + x * 9, 30 + y * 9, 8, 8, lv === null ? t.sq[0] : t.face[shade(lv, theme)],
      lv === null ? '' : anim('pop', (x + y) * 0.025), 2);
  });
  const letters = [...cfg.name.toUpperCase().slice(0, 8)].map(c => (GLYPHS[c] ?? GLYPHS[' ']).split(' '));
  const cols = letters.length * 6 + 1;
  const size = Math.min(21, Math.floor(800 / cols));
  const left = 440 + (800 - cols * size) / 2;
  for (let y = 0; y < 9; y++) for (let x = 0; x < cols; x++) {
    const X = left + x * size, Y = 48 + y * size;
    const on = x > 0 && y > 0 && y < 8 && (x - 1) % 6 < 5 && letters[Math.floor((x - 1) / 6)][y - 1][(x - 1) % 6] === '1';
    // fundo: gráfico de contribuições aleatório que se apaga
    const noise = (x * 7 + y * 13 + x * y) % 5;
    s += rect(X, Y, size - 3, size - 3, t.sq[0]);
    if (on) s += rect(X, Y, size - 3, size - 3, t.sq[3], anim('pop', 1.2 + x * 0.07)) +
      rect(X, Y, size - 3, size - 3, t.sq[4], ` opacity="0" class="sweep" style="animation-delay:${round(4 + x * 0.05)}s"`);
    else if (noise) s += rect(X, Y, size - 3, size - 3, t.sq[noise > 2 ? 2 : 1], ` opacity="0" class="noise" style="animation-delay:${round(x * 0.04)}s"`);
  }
  s += `<style>.noise{animation:noise 12s infinite}.sweep{animation:sweep 12s infinite}
@keyframes noise{0%,8%{opacity:1}18%,100%{opacity:0}}@keyframes sweep{0%,8%,100%{opacity:0}3%{opacity:1}}</style>`;
  s += text(left, 292, cfg.role, { size: 28, bold: true });
  s += text(left, 328, cfg.tagline, { size: 18, fill: t.sub });
  if (cfg.location) s += rect(left, 348, 11, 11, t.accent) + text(left + 20, 359, cfg.location, { size: 16, fill: t.sub });
  return s;
});

const hash = s => [...s].reduce((h, c) => Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0, 2166136261).toString(16).padStart(8, '0').slice(0, 7);
const about = theme => card('about', theme, 1280, 90 + cfg.about.length * 46, 'Sobre mim: ' + cfg.about.map(a => a.message).join('; '), ({ t, text, title }) => {
  let s = title('sobre', 'git log --graph');
  s += rect(55, 84, 4, (cfg.about.length - 1) * 46, t.accent, ' class="grow" style="animation-delay:.2s"', 2);
  cfg.about.forEach((a, i) => {
    const y = 84 + i * 46, d = 0.3 + i * 0.5;
    s += rect(49, y - 8, 16, 16, i ? t.accent : t.bg, (i ? '' : ` stroke="${t.accent}" stroke-width="3"`) + anim('pop', d), 4);
    let g = text(90, y + 6, hash(a.message), { size: 17, fill: t.sub });
    let x = 180;
    if (!i) { g += text(x, y + 6, '(HEAD -> main)', { size: 17, fill: t.accent, bold: true }); x += 160; }
    g += text(x, y + 6, a.message, { size: 17 }) + text(1240, y + 6, a.date, { size: 15, fill: t.sub, anchor: 'end' });
    s += `<g${anim('fade', d)}>${g}</g>`;
  });
  return s;
});

const logo = (name, x, y, size, fill) => {
  if (name === 'linkedin') // o simple-icons não tem o logo do LinkedIn
    return `<g transform="translate(${x} ${y}) scale(${size / 24})" fill="none" stroke="${fill}" stroke-width="2.2" stroke-linecap="round"><rect x="1.5" y="1.5" width="21" height="21" rx="4"/><path d="M7 11v6M7 7.2v.1M11.5 17v-6M11.5 13.5c0-3.4 5.5-3.4 5.5 0V17"/></g>`;
  if (!icons[name]) throw new Error(`Logo desconhecido: ${name}`);
  return `<path transform="translate(${x} ${y}) scale(${size / 24})" fill="${fill}" d="${icons[name].path}"/>`;
};

const PER_ROW = 6;
const stack = theme => card('stack', theme, 1280, 76 + Math.ceil(cfg.stack.length / PER_ROW) * 134, 'Stack: ' + cfg.stack.map(s => s[0]).join(', '), ({ t, text, title }) => {
  let s = title('stack', `ls ~/stack | wc -l  ${cfg.stack.length}`);
  cfg.stack.forEach(([name, icon], i) => {
    const x = 36 + (i % PER_ROW) * 203, y = 66 + Math.floor(i / PER_ROW) * 134;
    s += `<g${anim('flip', i * 0.15)}>` + rect(x, y, 193, 122, t.sq[0], '', 12) + logo(icon, x + 74, y + 22, 46, t.accent) +
      text(x + 96.5, y + 100, name, { size: 16, bold: true, anchor: 'middle' }) + '</g>';
  });
  return s;
});

const sampleTag = ({ t, text }, x) => data.sample ? text(x, 41, 'Dados de exemplo', { size: 13, fill: t.sub, anchor: 'end' }) : '';

const stats = theme => {
  const items = [['commits', data.commits], ['PRs', data.prs], ['issues', data.issues], ['stars', data.stars], ['repos', data.repos]];
  const max = Math.max(...items.map(i => i[1]), 1);
  return card('stats', theme, 630, 360, items.map(([k, v]) => `${v} ${k}`).join(', '), c => {
    const { t, text, title } = c;
    let s = title('stats', 'commits: 12 meses') + sampleTag(c, 600);
    items.forEach(([name, v], i) => {
      const x = 48 + i * 112;
      const n = v ? Math.max(1, Math.round(Math.log10(v + 1) / Math.log10(max + 1) * 11)) : 0;
      s += rect(x, 310, 86, 4, t.sq[1]);
      for (let b = 0; b < n; b++) s += rect(x, 290 - b * 19, 86, 16, t.sq[b === n - 1 ? 4 : 3], anim('drop', i * 0.2 + b * 0.12), 4);
      s += `<g${anim('fade', i * 0.2 + n * 0.12)}>` + text(x + 43, 298 - n * 19, String(v), { size: 22, bold: true, anchor: 'middle' }) + '</g>';
      s += text(x + 43, 338, name, { size: 14, fill: t.sub, anchor: 'middle' });
    });
    return s;
  });
};

const languages = theme => {
  const all = Object.entries(data.languages).sort((a, b) => b[1] - a[1]);
  const total = all.reduce((n, l) => n + l[1], 0);
  const top = all.slice(0, 4);
  const rest = total - top.reduce((n, l) => n + l[1], 0);
  if (rest > 0) top.push(['Outras', rest]);
  // maiores restos: a soma dá exatamente 100 quadrados
  const share = top.map(([name, v]) => ({ name, raw: total ? v / total * 100 : 0 }));
  share.forEach(l => l.n = Math.floor(l.raw));
  let missing = total ? 100 - share.reduce((n, l) => n + l.n, 0) : 0;
  for (const l of [...share].sort((a, b) => (b.raw % 1) - (a.raw % 1))) if (missing-- > 0) l.n++;
  return card('languages', theme, 630, 360, 'Linguagens: ' + share.map(l => `${l.name} ${l.n}%`).join(', '), c => {
    const { t, text, title } = c;
    const colors = theme === 'dark' ? ['#8B3DFF', '#C9A6FF', '#5E2FA8', '#F0E5FF', '#3B1F66'] : ['#5B1FB3', '#9F5CFF', '#2A0E55', '#C7A2F7', '#8E7BA8'];
    let s = title('linguagens', 'repos públicos') + sampleTag(c, 600);
    const fill = share.flatMap((l, i) => Array(l.n).fill(colors[i]));
    for (let i = 0; i < 100; i++) {
      const x = 36 + (i % 10) * 27, y = 66 + Math.floor(i / 10) * 27;
      s += rect(x, y, 23, 23, t.sq[0]);
      if (fill[i]) s += rect(x, y, 23, 23, fill[i], anim('pop', i * 0.03));
    }
    share.forEach((l, i) => {
      const y = 100 + i * 48;
      s += `<g${anim('fade', 0.4 + i * 0.4)}>` + rect(332, y - 13, 16, 16, colors[i]) + text(360, y + 1, l.name, { size: 16 }) +
        text(596, y + 1, `${l.n}%`, { size: 16, bold: true, anchor: 'end' }) + '</g>';
    });
    return s;
  });
};

const fmt = d => d ? `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(2, 4)}` : '';
function streaks(days) {
  let best = { n: 0, from: 0 }, run = 0;
  days.forEach((d, i) => { run = d.count ? run + 1 : 0; if (run > best.n) best = { n: run, from: i - run + 1 }; });
  // o dia de hoje ainda sem contribuição não quebra a sequência
  let end = days.length - 1, cur = 0;
  if (end >= 0 && !days[end].count) end--;
  while (end - cur >= 0 && days[end - cur].count) cur++;
  return { best, cur, curFrom: end - cur + 1, end };
}
const streak = theme => {
  const days = data.weeks.flat();
  const { best, cur, curFrom, end } = streaks(days);
  return card('streak', theme, 1280, 300, `${data.total} contribuições no último ano, sequência atual ${cur} dias, maior ${best.n} dias`, c => {
    const { t, text, title } = c;
    let s = title('sequência', 'último ano') + sampleTag(c, 1244);
    const max = Math.max(...days.map(d => d.count), 1);
    let i = 0;
    data.weeks.forEach((week, w) => week.forEach(d => {
      const x = 36 + w * 17, y = 100 + d.weekday * 21;
      const lv = d.count ? Math.min(4, Math.ceil(d.count / max * 4)) : 0;
      s += rect(x, y, 14, 17, t.sq[lv], anim('pop', w * 0.035 + d.weekday * 0.03), 3);
      if (i >= best.from && i < best.from + best.n)
        s += rect(x, y, 14, 17, theme === 'dark' ? '#F4EEFB' : '#160B24', ` opacity="0" class="lit" style="animation-delay:${round(3.2 + (i - best.from) * Math.min(0.2, 3 / best.n))}s;opacity:0"`, 3);
      i++;
    }));
    [['contribuições', String(data.total), `${fmt(days[0]?.date)} – ${fmt(days.at(-1)?.date)}`],
     ['sequência atual', `${cur}d`, cur ? `${fmt(days[curFrom].date)} – ${fmt(days[end].date)}` : '—'],
     ['maior sequência', `${best.n}d`, best.n ? `${fmt(days[best.from].date)} – ${fmt(days[best.from + best.n - 1].date)}` : '—'],
    ].forEach(([label, value, range], k) => {
      const y = 92 + k * 68;
      s += `<g${anim('fade', 0.5 + k * 0.5)}>` + text(1060, y + 30, value, { size: 34, bold: true, fill: t.accent, anchor: 'end' }) +
        text(1076, y + 13, label, { size: 14, bold: true }) + text(1076, y + 33, range, { size: 12, fill: t.sub }) + '</g>';
    });
    return s;
  });
};

const projectsTitle = theme => card('projects', theme, 1280, 72, 'Projetos em destaque', ({ title }) => title('projetos', 'ls ~/destaques'));

function wrap(str, width) {
  const lines = [''];
  for (const word of str.split(' ')) {
    const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (next.length > width && lines.at(-1)) lines.push(word); else lines[lines.length - 1] = next;
  }
  return lines;
}
const project = (p, i) => theme => card(`project-${i + 1}`, theme, 630, 230, `${p.name}: ${p.description}`, ({ t, text }) => {
  let s = rect(32, 32, 16, 16, t.accent, anim('pop', 0.1)) + `<g${anim('fade', 0.2)}>${text(62, 49, p.name, { size: 26, bold: true })}</g>`;
  wrap(p.description, 50).slice(0, 3).forEach((line, k) =>
    s += `<g${anim('fade', 0.5 + k * 0.25)}>${text(32, 92 + k * 28, line, { size: 18, fill: t.sub })}</g>`);
  s += rect(32, 188, 14, 14, t.sq[3], anim('pop', 1.3)) + `<g${anim('fade', 1.3)}>${text(54, 200, p.language, { size: 15 })}</g>`;
  let x = 598;
  [...p.tags].reverse().forEach((tag, k) => {
    const w = tag.length * 8.4 + 22;
    x -= w;
    s += `<g${anim('pop', 1.5 + k * 0.15)}>` + rect(x, 180, w, 30, t.sq[0], ` stroke="${t.border}"`, 7) + text(x + w / 2, 200, tag, { size: 14, anchor: 'middle' }) + '</g>';
    x -= 8;
  });
  return s;
});

const link = l => theme => card(`link-${l.label.toLowerCase()}`, theme, 300, 80, l.label, ({ t, text }) => {
  const x = (300 - (28 + 14 + l.label.length * 12)) / 2;
  return `<g${anim('pop', 0.2)}>${logo(l.icon, x, 26, 28, t.accent)}</g><g${anim('fade', 0.5)}>${text(x + 42, 47, l.label, { size: 20, bold: true })}</g>`;
});

const footer = theme => card('footer', theme, 1280, 130, 'git push origin main: Everything up-to-date', ({ t, text }) => {
  let s = text(36, 40, '$ git push origin main', { size: 18, bold: true });
  for (let i = 0; i < 60; i++) s += rect(36 + i * 20.2, 60, 16, 16, t.sq[0]) + rect(36 + i * 20.2, 60, 16, 16, t.sq[i > 54 ? 4 : 3], anim('pop', 0.4 + i * 0.05));
  s += `<g${anim('fade', 3.6)}>${text(36, 108, 'Everything up-to-date', { size: 16, fill: t.sub })}</g>`;
  return s;
});

// ---------- saída ----------
await mkdir(new URL('cards/', dir), { recursive: true });
const all = [header, about, stack, stats, languages, streak, projectsTitle, ...cfg.projects.map(project), ...cfg.links.map(link), footer];
for (const theme of Object.keys(THEMES)) for (const draw of all) await draw(theme);

const pic = (name, alt, width) =>
  `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg"><img src="profile/cards/${name}-light.svg" width="${width}" alt="${esc(alt)}"></picture>`;
const p = (...items) => `<p align="center">\n  ${items.join('\n  ')}\n</p>`;
const linked = (url, html) => `<a href="${esc(url)}">${html}</a>`;
const projects = cfg.projects.map((x, i) => {
  const img = pic(`project-${i + 1}`, `${x.name}: ${x.description}`, '49%');
  return x.url ? linked(x.url, img) : img; // repositório privado: card sem link
});
const pairs = [];
for (let i = 0; i < projects.length; i += 2) pairs.push(p(...projects.slice(i, i + 2)));

await writeFile(new URL('../README.md', dir), [
  '<!-- Gerado por profile/render.mjs. Edite profile/config.json, não este arquivo. -->',
  p(pic('header', `${cfg.name}: ${cfg.role}`, '100%')),
  p(pic('about', 'Sobre mim: ' + cfg.about.map(a => a.message).join('; '), '100%')),
  p(pic('stack', 'Stack: ' + cfg.stack.map(s => s[0]).join(', '), '100%')),
  p(pic('stats', 'Estatísticas do GitHub', '49%'), pic('languages', 'Linguagens mais usadas', '49%')),
  p(pic('streak', 'Contribuições e sequências do último ano', '100%')),
  p(pic('projects', 'Projetos em destaque', '100%')),
  ...pairs,
  p(...cfg.links.map(l => linked(l.url, pic(`link-${l.label.toLowerCase()}`, l.label, '23%')))),
  p(pic('footer', 'git push origin main: Everything up-to-date', '100%')),
].join('\n\n') + '\n');

// prévia local nos dois temas (?static congela as animações)
const readme = await readFile(new URL('../README.md', dir), 'utf8');
const column = theme => `<div style="background:${theme === 'dark' ? '#0d1117' : '#fff'};padding:20px"><div style="width:846px;margin:auto">` +
  readme.replace(/<source[^>]*>/g, '').replaceAll('-light.svg', `-${theme}.svg`) + '</div></div>';
await writeFile(new URL('../preview.html', dir), `<!doctype html><meta charset="utf-8"><title>Prévia do perfil</title><body style="margin:0">${column('dark')}${column('light')}`);
console.log(`Cards gerados${data.sample ? ' (dados de exemplo)' : ''}. Prévia: preview.html`);
