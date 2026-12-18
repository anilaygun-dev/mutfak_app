// Saf mantik: DOM ve telefon API'si yok, dogrudan test edilebilir.
import { RECIPES } from './recipes.js';

export const DAYS = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
export const DAYS_SHORT = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

// ---------- metin normalizasyonu ----------
export function normalize(s) {
  return String(s || '')
    .replace(/İ/g, 'i').replace(/I/g, 'i')
    .toLowerCase()
    .replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function titleCase(s) {
  const t = String(s || '').trim();
  if (!t) return t;
  return t.charAt(0).toLocaleUpperCase('tr-TR') + t.slice(1).toLocaleLowerCase('tr-TR');
}

function lev(a, b) {
  const m = a.length, n = b.length;
  if (Math.abs(m - n) > 1) return 2;
  const d = Array.from({ length: m + 1 }, (_, i) => [i]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return d[m][n];
}

// ---------- urun adi eslestirme (sadece kurallar) ----------
export const BASE_ALIASES = {
  'Süt': ['sut', 'yarim yagli sut', 'tam yagli sut', 'pinar sut', 'icim sut'],
  'Yumurta': ['yumurta', 'yumurta 10 lu', 'yumurta 15 li', 'gezen tavuk yumurta'],
  'Beyaz peynir': ['beyaz peynir', 'tam yagli peynir', 'klasik beyaz peynir', 'ezine peynir'],
  'Domates': ['domates', 'domates salkim', 'domates kg'],
  'Salatalık': ['salatalik', 'hiyar', 'salatalik kg'],
  'Zeytin': ['zeytin', 'siyah zeytin', 'yesil zeytin'],
  'Tavuk göğsü': ['tavuk gogsu', 'tavuk gogus', 'tav gogus', 'tavuk fileto', 'piliç göğüs', 'pilic gogus'],
  'Dondurulmuş sebze': ['dondurulmus sebze', 'donmus sebze', 'karisik sebze', 'bezelye'],
  'Pirinç': ['pirinc', 'baldo pirinc', 'pirinc baldo', 'osmancik pirinc'],
  'Makarna': ['makarna', 'spagetti', 'burgu makarna', 'penne', 'kalem makarna'],
  'Zeytinyağı': ['zeytinyagi', 'sizma zeytinyagi', 'riviera zeytinyagi'],
  'Çay': ['cay', 'siyah cay', 'dogus cay', 'caykur cay', 'filiz cay'],
  'Yoğurt': ['yogurt', 'suzme yogurt', 'sut yogurt', 'kase yogurt'],
  'Ekmek': ['ekmek', 'somun', 'simit', 'tost ekmegi', 'sandvic ekmegi']
};

const STOP = new Set(['kg', 'gr', 'g', 'gm', 'lt', 'l', 'ml', 'cl', 'adet', 'ad', 'paket', 'pk', 'pkt', 'li', 'lu', 'x', 'tane', 'kutu', 'sise', 'kap', 'bag', 'sf']);
const NON_FOOD = ['deterjan', 'sampuan', 'sabun', 'cop', 'poset', 'tuvalet', 'kagit havlu', 'pil', 'ampul', 'bulasik', 'camasir', 'yumusatici', 'dis macun', 'firca', 'pamuk', 'diş', 'cop torbasi', 'peçete', 'pecete', 'mendil'];
const NOT_PRODUCT = [
  [/\bindirim\b|\bkampanya\b/, 'İndirim satırı, ürün sayılmadı'],
  [/\biade\b/, 'İade satırı, ürün alınmış sayılmadı'],
  [/\btoplam\b|\bara toplam\b|\btop\b\s*\d|\bgenel toplam\b/, 'Toplam satırı, ürün sayılmadı'],
  [/\bkdv\b|\btopkdv\b|\bvergi\b/, 'Vergi satırı, ürün sayılmadı'],
  [/\bnakit\b|\bkredi\b|\bkart\b|\bpos\b|\bpara ustu\b|\bodenen\b|\bfis no\b|\bfis\b.*\bno\b|\btarih\b|\bsaat\b|\bmagaza\b|\bteşekkür\b|\btesekkur\b|\bbanka\b|\bkasa\b|\bkasiyer\b/, 'Ödeme/bilgi satırı, ürün sayılmadı']
];

export function cleanRaw(raw) {
  const toks = normalize(raw).split(' ').filter(Boolean).map((t) => t.replace(/^\d+(li|lu|kg|gr|g|lt|l|ml)$/, '')).filter(Boolean);
  return toks.filter((t) => !/^\d+$/.test(t) && !STOP.has(t));
}

function tokMatch(rawTok, nameTok) {
  if (rawTok === nameTok) return true;
  if (rawTok.length >= 3 && nameTok.startsWith(rawTok) && nameTok.length - rawTok.length <= 2) return true;
  if (rawTok.length >= 5 && nameTok.length >= 5 && lev(rawTok, nameTok) <= 1) return true;
  return false;
}

export function notProductReason(raw) {
  const n = normalize(raw);
  for (const [re, msg] of NOT_PRODUCT) if (re.test(n)) return msg;
  const nf = NON_FOOD.map(normalize).find((w) => n.includes(w));
  if (nf) return 'Mutfak dışı, atlandı';
  return null;
}

// raw: fisteki / sesteki ad. items: stok. learned: [{raw,name}]
export function matchProduct(raw, items, learned = [], opts = {}) {
  const nr = normalize(raw);
  if (!nr) return null;
  const nl = learned.find((l) => normalize(l.raw) === nr);
  if (nl) { const it = items.find((i) => i.name === nl.name); if (it) return it; }
  const rt = cleanRaw(raw);
  if (!rt.length) return null;
  const joined = rt.join(' ');
  let best = null, bestScore = 0;
  for (const it of items) {
    const names = [normalize(it.name), ...(BASE_ALIASES[it.name] || []).map(normalize), ...(it.aliases || []).map(normalize)];
    for (const nm of names) {
      const nt = nm.split(' ').filter((t) => !STOP.has(t) && !/^\d+$/.test(t));
      if (!nt.length) continue;
      if (nm === joined) return it;
      // urun adinin tum kelimeleri fis kelimeleri arasinda bulunmali
      const ok = nt.every((n) => rt.some((r) => tokMatch(r, n)));
      if (ok) {
        const score = nt.join('').length + (rt.length === nt.length ? 2 : 0);
        if (score > bestScore) { best = it; bestScore = score; }
      } else if (opts.reverse && rt.every((r) => nt.includes(r))) {
        // tarif malzemesi urun adinin bir parcasi: 'Kiyma' -> 'Dana kiyma'
        const score = rt.join('').length - 1;
        if (score > bestScore) { best = it; bestScore = score; }
      }
    }
  }
  return best;
}

// ---------- birim ve miktar ----------
export const UNITS = ['adet', 'şişe', 'kap', 'paket', 'kg', 'lt'];
export const stepOf = (it) => (['kg', 'lt', 'l'].includes(String(it.unit || '').toLowerCase()) ? 0.5 : 1);
export const r2 = (n) => Math.round(n * 100) / 100;
export function fmtQty(n) { const r = r2(n); return Number.isInteger(r) ? String(r) : String(r).replace('.', ','); }

// ---------- durum ----------
export function defaultMin(target) { return Math.max(1, Math.floor((target || 2) / 2)); }

export function statusOf(it) {
  if (it.count) {
    if (it.qty <= 0) return 'out';
    if (it.qty < (it.min != null ? it.min : defaultMin(it.target))) return 'low';
    return 'var';
  }
  return it.status || 'var';
}

export function newItem(p) {
  const count = !!p.count;
  const target = p.target || (count ? 6 : 0);
  return {
    id: p.id, name: p.name, place: p.place || 'Buzdolabı', count,
    qty: count ? (p.qty != null ? p.qty : target) : 0,
    target, unit: p.unit || 'adet',
    weekStart: count ? (p.qty != null ? p.qty : target) : 0,
    min: count ? (p.min != null ? p.min : defaultMin(target)) : 0,
    status: p.status || 'var', hist: p.hist || [], owed: 0, aliases: [], expiry: p.expiry || null
  };
}

export function seedItems() {
  const I = (id, name, place, o = {}) => newItem({ id, name, place, ...o });
  return [
    I(1, 'Süt', 'Buzdolabı', { count: true, unit: 'şişe', qty: 3, target: 3, min: 2, hist: [3, 3, 3] }),
    I(2, 'Yumurta', 'Buzdolabı', { count: true, unit: 'adet', qty: 3, target: 10, min: 5, hist: [8, 7, 8] }),
    I(3, 'Beyaz peynir', 'Buzdolabı'),
    I(4, 'Domates', 'Buzdolabı', { status: 'out' }),
    I(5, 'Salatalık', 'Buzdolabı'),
    I(6, 'Zeytin', 'Buzdolabı'),
    I(7, 'Tavuk göğsü', 'Dondurucu', { status: 'out' }),
    I(8, 'Dondurulmuş sebze', 'Dondurucu'),
    I(9, 'Pirinç', 'Kiler'),
    I(10, 'Makarna', 'Kiler', { status: 'low' }),
    I(11, 'Zeytinyağı', 'Kiler'),
    I(12, 'Çay', 'Kiler'),
    I(13, 'Yoğurt', 'Buzdolabı', { count: true, unit: 'kap', qty: 4, target: 4, min: 2, hist: [3, 4, 4] }),
    I(14, 'Ekmek', 'Kiler', { count: true, unit: 'adet', qty: 0, target: 2, min: 1, hist: [3, 3, 2] })
  ];
}

export function nextId(items) { return items.reduce((m, i) => Math.max(m, i.id), 0) + 1; }

// ---------- alinacaklar ----------
export function buyList(items, extras = []) {
  const out = [];
  for (const it of items) {
    const st = statusOf(it);
    const owed = it.owed || 0;
    if (st === 'var' && owed <= 0) continue;
    let need = 0;
    if (it.count) need = Math.max(owed, r2(it.target - it.qty), stepOf(it));
    out.push({ id: it.id, name: it.name, count: it.count, need, unit: it.unit, reason: st === 'out' ? 'Bitti' : (st === 'low' ? 'Azalıyor' : 'Eksik kaldı'), extra: false });
  }
  for (const e of extras) out.push({ id: e.id, name: e.name, count: false, need: 0, unit: '', reason: 'Tek seferlik', extra: true });
  return out;
}

export function notifBody(items, extras = []) {
  const l = buyList(items, extras);
  if (!l.length) return 'Alışveriş günü. Alınacaklar listene bak.';
  const names = l.slice(0, 4).map((x) => x.name).join(', ') + (l.length > 4 ? ' ve diğerleri' : '');
  return 'Son kontrolünde ' + l.length + ' ürün eksikti: ' + names + '. Güncel listeyi görmek için dokun.';
}
export const CHECK_NOTIF_BODY = 'Buzdolabını say: haftalık kontrol zamanı. Dokun, başlayalım.';

// Haftalik dosya yedegi vakti geldi mi (sunucu gerekmez, paylasma menusuyle Drive'a vb. gonderilir)
export function backupDue(lastISO, now = Date.now(), days = 7) {
  if (!lastISO) return true;
  const t0 = Date.parse(lastISO);
  if (isNaN(t0)) return true;
  return now - t0 >= days * 86400000;
}

// Capacitor weekday: Pazar=1 ... Cumartesi=7. Bizde 0=Pazartesi.
export function capWeekday(day) { return ((day + 1) % 7) + 1; }

export function fmtTime(min) {
  const h = Math.floor(min / 60), m = min % 60;
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
}

// ---------- alisveristen donus ----------
// checked: {id:true}; bought: {id:adet}; extras: [{id}] ; extrasChecked: {id:true}
export function commitShopping(items, extras, checked, bought) {
  let partial = false;
  const list = buyList(items, extras);
  const needById = Object.fromEntries(list.map((l) => [l.id, l.need]));
  const out = items.map((it) => {
    if (!checked[it.id]) return it;
    if (it.count) {
      const need = needById[it.id] || Math.max(stepOf(it), r2(it.target - it.qty));
      const got = bought[it.id] != null ? bought[it.id] : need;
      if (got < need) partial = true;
      const qty = r2(it.qty + got);
      return { ...it, qty, weekStart: qty, owed: Math.max(0, r2(need - got)), status: 'var', expiry: freshExpiry(it) };
    }
    return { ...it, status: 'var', owed: 0, expiry: freshExpiry(it) };
  });
  const rest = extras.filter((e) => !checked[e.id]);
  return { items: out, extras: rest, partial };
}

// ---------- haftalik kontrol / tuketim ----------
export function applyWeeklyCount(it, qty) {
  const used = Math.max(0, it.weekStart - qty);
  const hist = [...(it.hist || []), r2(used)].slice(-8);
  return { ...it, qty, weekStart: qty, owed: 0, hist };
}

export function insights(items, dismissed = {}) {
  const rows = [];
  for (const it of items) {
    if (!it.count || !(it.hist || []).length) continue;
    const last = it.hist.slice(-4);
    const avg = last.reduce((a, b) => a + b, 0) / last.length;
    const sug = Math.max(stepOf(it), Math.round(avg / stepOf(it)) * stepOf(it));
    rows.push({ id: it.id, name: it.name, unit: it.unit, used: it.hist[it.hist.length - 1], avg: Math.round(avg * 10) / 10, target: it.target, sug, suggest: Math.abs(avg - it.target) >= 2 && !dismissed[it.id] });
  }
  return rows;
}

export function applyTarget(it, target) {
  return { ...it, target, min: Math.min(it.min, target) };
}

// ---------- sesli cumle ----------
const NUM_WORDS = { bir: 1, iki: 2, uc: 3, dort: 4, bes: 5, alti: 6, yedi: 7, sekiz: 8, dokuz: 9, on: 10, onbir: 11, oniki: 12, onuc: 13, ondort: 14, onbes: 15, yirmi: 20, otuz: 30, yarim: 0.5 };
const UNIT_WORDS = { tane: 'adet', adet: 'adet', sise: 'şişe', kap: 'kap', paket: 'paket', kutu: 'kutu', kilo: 'kg', kg: 'kg', litre: 'lt', demet: 'demet', somun: 'adet', ekmek: null };

function numTok(t) {
  if (/^\d+([.,]\d+)?$/.test(t)) return parseFloat(t.replace(',', '.'));
  if (t in NUM_WORDS) return NUM_WORDS[t];
  return null;
}

export function parseVoice(text, items, learned = []) {
  const raw = String(text || '').replace(/İ/g, 'i').toLowerCase();
  const parts = raw.split(/\s*[,;]\s*|\s+(?:ve|sonra|ayrıca|bir de)\s+/).map((s) => s.trim()).filter(Boolean);
  const res = [];
  for (const part of parts) {
    let toks = normalize(part).split(' ').filter(Boolean);
    let qty = null, unit = null, status = null, min = null;
    // minimum / en az
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i];
      if (t === 'minimum' || t === 'kritik' || t === 'sinir' || (t === 'en' && toks[i + 1] === 'az')) {
        let j = i + (t === 'en' ? 2 : 1);
        if (toks[j] === 'deger' || toks[j] === 'olsun' || toks[j] === 'sayisi') j++;
        const n = numTok(toks[j] || '');
        if (n != null) { min = n; toks.splice(i, j - i + 1); i--; }
        else { toks.splice(i, 1); i--; }
      }
    }
    // durum
    const joined = toks.join(' ');
    if (/\b(bitti|kalmadi|bitmis|yok)\b/.test(joined)) status = 'out';
    else if (/\b(azaldi|azaliyor|azalmis|azalmak)\b/.test(joined)) status = 'low';
    else if (/\b(var|dolu|yeterli)\b/.test(joined)) status = 'var';
    toks = toks.filter((t) => !['bitti', 'kalmadi', 'bitmis', 'yok', 'azaldi', 'azaliyor', 'azalmis', 'var', 'dolu', 'yeterli', 'olsun', 'tane', 'adet'].includes(t) || false);
    // sayi ve birim
    const nameToks = [];
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i];
      const n = numTok(t);
      if (n != null && qty == null) { qty = n; continue; }
      if (t in UNIT_WORDS && UNIT_WORDS[t]) { unit = UNIT_WORDS[t]; continue; }
      nameToks.push(t);
    }
    // "tane/adet" yukarida silindi; birim adet varsay
    if (/\b(tane|adet)\b/.test(normalize(part))) unit = unit || 'adet';
    const name = nameToks.join(' ').trim();
    if (!name) continue;
    const item = matchProduct(name, items, learned);
    res.push({ rawName: name, item, name: item ? item.name : titleCase(name), qty, unit, status, min, isNew: !item });
  }
  return res;
}

export function applyVoice(items, parsed) {
  let list = [...items];
  let id = nextId(list);
  const changed = [];
  for (const p of parsed) {
    const idx = p.item ? list.findIndex((i) => i.id === p.item.id) : -1;
    if (idx >= 0) {
      let it = { ...list[idx] };
      if (it.count && p.qty != null) { it.qty = p.qty; it.weekStart = p.qty; it.owed = 0; if (it.target < p.qty) it.target = p.qty; }
      if (it.count && p.min != null) it.min = p.min;
      if (!it.count && p.status) it.status = p.status;
      if (it.count && p.status === 'out') { it.qty = 0; it.weekStart = Math.max(it.weekStart, 0); }
      list[idx] = it;
    } else {
      const count = p.qty != null;
      const it = newItem({ id: id++, name: p.name, count, qty: p.qty != null ? p.qty : undefined, target: count ? Math.max(p.qty, 1) : 0, unit: p.unit || 'adet', min: p.min != null ? p.min : undefined, status: p.status || 'var' });
      list.push(it);
    }
    changed.push(p.name);
  }
  return { items: list, changed };
}

// ---------- fis ----------
const PRICE_TAIL = /[\s*]*[%]?\d{1,3}(?:[.,]\d{3})*[.,]\d{2}\s*[*A-Za-z]?\s*$/;

export function parseReceipt(text, items, learned = []) {
  const rows = [];
  const lines = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  // Fiste urun satirlarinin sonunda fiyat olur. Yeterince fiyatli satir varsa baslik/adres satirlari yok sayilir.
  const priced = lines.filter((l) => PRICE_TAIL.test(l)).length;
  const strict = priced >= 2;
  for (const line of lines) {
    if (strict && !PRICE_TAIL.test(line)) continue;
    let raw = line.replace(PRICE_TAIL, '').replace(PRICE_TAIL, '').trim();
    raw = raw.replace(/^\d{6,}\s*/, '').trim(); // barkod
    if (!raw || /^[\d\s.,*%-]+$/.test(raw)) continue;
    if (normalize(raw).length < 3) continue;
    const reason = notProductReason(raw);
    if (reason) { rows.push({ raw, kind: 'skip', reason }); continue; }
    const it = matchProduct(raw, items, learned);
    if (it) rows.push({ raw, kind: 'match', itemId: it.id, name: it.name, qty: qtyFromRaw(raw, it) });
    else rows.push({ raw, kind: 'miss' });
  }
  return rows;
}

export function qtyFromRaw(raw, it) {
  const n = normalize(raw);
  if (!it.count) return 1;
  if (['kg', 'lt'].includes(it.unit)) {
    const w = String(raw).toLowerCase().match(/(\d+(?:[.,]\d+)?)\s*(kg|kilo|lt|litre)\b/);
    if (w) return r2(parseFloat(w[1].replace(',', '.')));
    return 1;
  }
  let m = n.match(/\b(\d+)\s*(li|lu)\b/) || String(raw).toLowerCase().match(/(\d+)\s*(l[iıuü])\b/);
  if (m && it.unit === 'adet') return parseInt(m[1], 10);
  m = n.match(/\b(\d+)\s*(adet|ad)\b/) || n.match(/\bx\s*(\d+)\b/) || n.match(/\b(\d+)\s*x\b/);
  if (m) return parseInt(m[1], 10);
  return 1;
}

export function applyReceipt(items, rows) {
  const ids = {}, bought = {};
  for (const r of rows) {
    if (r.kind !== 'match') continue;
    ids[r.itemId] = true;
    bought[r.itemId] = (bought[r.itemId] || 0) + (r.qty || 1);
  }
  return { ids, bought };
}

// ---------- menu ----------
export { RECIPES };

export function ingStatus(name, items, learned = []) {
  const it = matchProduct(name, items, learned, { reverse: true });
  return { name, ok: !!it && statusOf(it) !== 'out', known: !!it };
}

export function scoreMenuEntry(entry, items, learned = []) {
  const ing = entry.ing.map((n) => ingStatus(n, items, learned));
  const missing = ing.filter((x) => !x.ok).map((x) => x.name);
  return { title: entry.title, ing, missing, ready: missing.length === 0 };
}

export function buildMenu(items, { days = 7, avoid = [], seed = 0, learned = [], exclude = [], recipes = RECIPES } = {}) {
  const ex = new Set(exclude);
  recipes = recipes.filter((r) => !ex.has(r.title));
  const scored = recipes.map((r, i) => ({ ...scoreMenuEntry(r, items, learned), i }));
  const av = new Set(avoid);
  scored.sort((a, b) => (a.missing.length - b.missing.length) || ((av.has(a.title) ? 1 : 0) - (av.has(b.title) ? 1 : 0)) || (((a.i + seed) % recipes.length) - ((b.i + seed) % recipes.length)));
  const pick = scored.slice(0, days);
  return pick.map((r, k) => ({ day: DAYS_SHORT[k % 7], title: r.title, ing: r.ing, missing: r.missing, ready: r.ready }));
}

export function menuMissing(menu) { return [...new Set(menu.flatMap((m) => m.missing))]; }

export function menuShareText(menu) {
  const miss = menuMissing(menu);
  return 'Bu haftanın menüsü\n\n' + menu.map((m) => m.day + ': ' + m.title).join('\n') + (miss.length ? '\n\nAlınacak: ' + miss.join(', ') : '');
}

// ---------- yedek ----------
export function exportData(state) {
  return JSON.stringify({ app: 'mutfak-stok', version: 1, exportedAt: new Date().toISOString(), data: state }, null, 2);
}

export function importData(text) {
  const o = JSON.parse(text);
  if (!o || o.app !== 'mutfak-stok' || !o.data || !Array.isArray(o.data.items)) throw new Error('Bu dosya Mutfak Stok yedeği değil');
  return o.data;
}

// ---------- barkod ----------
export function normBarcode(code) {
  const s = String(code == null ? '' : code).trim().replace(/\s+/g, '');
  return s.length >= 4 && s.length <= 40 ? s : '';
}

// mode: 'add' | 'remove'. n: adet (sayilan urunde n adim). Sayilamayan urunde durum degisir.
export function applyBarcode(items, id, mode, n = 1) {
  const it = items.find((x) => String(x.id) === String(id));
  if (!it) return { items, label: '', changed: false };
  const times = Math.max(1, Math.min(99, Math.floor(Number(n)) || 1));
  let next = it, label = '', changed = true;
  if (it.count) {
    const s = stepOf(it), amount = r2(s * times);
    if (mode === 'add') {
      const q = r2(it.qty + amount);
      next = { ...it, qty: q, weekStart: Math.max(it.weekStart, q), owed: 0, expiry: freshExpiry(it) };
      label = it.name + ' +' + fmtQty(amount);
    } else if (it.qty <= 0) { changed = false; label = it.name + ' zaten bitti'; }
    else { const take = Math.min(it.qty, amount); next = { ...it, qty: Math.max(0, r2(it.qty - take)), owed: 0 }; label = it.name + ' −' + fmtQty(take); }
  } else {
    const cur = it.status || 'var';
    if (mode === 'add') {
      if (cur === 'var') { changed = false; label = it.name + ' zaten var'; }
      else { next = { ...it, status: 'var', expiry: freshExpiry(it) }; label = it.name + ': Var'; }
    } else if (cur === 'out') { changed = false; label = it.name + ' zaten bitti'; }
    else { const st = cur === 'var' ? 'low' : 'out'; next = { ...it, status: st }; label = it.name + ': ' + (st === 'low' ? 'Azalıyor' : 'Bitti'); }
  }
  return { items: changed ? items.map((x) => (x === it ? next : x)) : items, label, changed };
}

// ---------- son kullanma tarihi (SKT) ----------
export const SOON_DAYS = 3;
const MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

// 'YYYY-MM-DD' gecerliyse aynisini, degilse '' doner.
export function normExpiry(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s == null ? '' : s).trim());
  if (!m) return '';
  const y = +m[1], mo = +m[2], d = +m[3], dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d && y >= 2000 && y <= 2100 ? m[0] : '';
}
export function fmtDate(iso) { const e = normExpiry(iso); return e ? +e.slice(8) + ' ' + MONTHS[+e.slice(5, 7) - 1] : ''; }

// Bugunden SKT'ye kalan gun (yerel takvim gunu). Gecmisse negatif. Tarih yoksa null.
export function daysLeft(expiry, now = Date.now()) {
  const e = normExpiry(expiry);
  if (!e) return null;
  const n = new Date(now), today = Date.UTC(n.getFullYear(), n.getMonth(), n.getDate());
  return Math.round((Date.UTC(+e.slice(0, 4), +e.slice(5, 7) - 1, +e.slice(8)) - today) / 86400000);
}

// Bitmis urunun SKT'si anlamsizdir: yeniden stok girince eskisi silinir.
export function freshExpiry(it) { return statusOf(it) === 'out' ? null : (it.expiry || null); }

export function expiryInfo(it, now = Date.now()) {
  const days = daysLeft(it.expiry, now);
  if (days == null || statusOf(it) === 'out') return null;
  const level = days < 0 ? 'expired' : days <= SOON_DAYS ? 'soon' : 'ok';
  const label = days < 0 ? 'SKT geçti' : days === 0 ? 'SKT bugün' : days === 1 ? 'SKT yarın' : level === 'soon' ? 'SKT ' + days + ' gün' : 'SKT ' + fmtDate(it.expiry);
  return { days, level, label };
}

// Tarihi yaklasan ya da gecen urunler, en yakin once.
export function expiringSoon(items, now = Date.now()) {
  return items.map((it) => ({ it, info: expiryInfo(it, now) })).filter((x) => x.info && x.info.level !== 'ok')
    .sort((a, b) => a.info.days - b.info.days).map((x) => ({ id: x.it.id, name: x.it.name, days: x.info.days, label: x.info.label }));
}

// Her urun icin tek bildirim: SKT'den 2, 1 ya da 0 gun once saat 09:00'dan, gelecekte olan ilki.
export function expiryAlerts(items, now = Date.now(), hour = 9) {
  const out = [];
  for (const it of items) {
    const info = expiryInfo(it, now), idn = Number(it.id);
    if (!info || info.days < 0 || !Number.isFinite(idn)) continue;
    const e = normExpiry(it.expiry);
    for (const off of [2, 1, 0]) {
      const at = new Date(+e.slice(0, 4), +e.slice(5, 7) - 1, +e.slice(8) - off, hour, 0, 0).getTime();
      if (at > now + 60000) {
        out.push({ id: 1000 + idn, at, title: 'Son kullanma yaklaşıyor', body: it.name + ': son kullanma ' + (off === 0 ? 'bugün' : off === 1 ? 'yarın' : '2 gün sonra') + '.' });
        break;
      }
    }
  }
  return out;
}
