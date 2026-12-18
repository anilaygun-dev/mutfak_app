import * as L from './logic.js';
import * as N from './native.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- durum ----------
const DEFAULT = () => ({
  items: [], extras: [], checked: {}, bought: {}, learned: [], pending: [], dismissed: {}, barcodes: {},
  menu: null, menuSeed: 0, checkIdx: 0, excluded: [],
  settings: { onboarded: false, notifOn: true, notifDay: 5, notifMin: 600, checkOn: true, checkDay: 4, checkMin: 1080, theme: 'auto', fontScale: 1, lastBackupAt: null, backupSnoozeUntil: 0 }
});
let S = Object.assign(DEFAULT(), N.loadState() || {});
S.settings = Object.assign(DEFAULT().settings, S.settings || {});
const U = { tab: S.settings.onboarded ? 'fridge' : 'onboard', place: 'Tümü', edit: null, voice: { step: 0, text: '', parsed: [], from: 'fridge' }, scan: null, bc: null, bcTyped: '', bcPick: '', bcNewName: '', bcNewCount: true, snack: null, undo: null, extraText: '', typed: '', pendingPick: {} };

const PLACES = ['Buzdolabı', 'Dondurucu', 'Kiler'];
let notifTimer = null;

function persist() {
  N.saveState(S);
  clearTimeout(notifTimer);
  notifTimer = setTimeout(refreshNotif, 400);
}
async function refreshNotif() {
  const s = S.settings, on = s.onboarded;
  U.notifResult = await N.scheduleWeekly({ id: 1, on: s.notifOn && on, day: s.notifDay, min: s.notifMin, title: 'Mutfak Stok', body: L.notifBody(S.items, S.extras), open: 'buy' });
  await N.scheduleExpiries(on && s.expOn !== false ? L.expiryAlerts(S.items, Date.now()) : []);
  await N.scheduleWeekly({ id: 3, on: s.checkOn && on, day: s.checkDay, min: s.checkMin, title: 'Haftalık kontrol', body: L.CHECK_NOTIF_BODY, open: 'check' });
}
function applyView() {
  const r = document.documentElement;
  r.dataset.theme = S.settings.theme || 'auto';
  r.style.setProperty('--fs', String(S.settings.fontScale || 1));
}
function set(patch, ui) { Object.assign(S, patch || {}); if (ui) Object.assign(U, ui); persist(); render(); }
function go(tab, extra) { U.tab = tab; if (extra) Object.assign(U, extra); render(); }
function snackShow(text, undo) {
  clearTimeout(U.snackT);
  U.snack = text; U.undo = undo || null;
  U.snackT = setTimeout(() => { U.snack = null; U.undo = null; renderSnack(); }, undo ? 6000 : 2500);
  renderSnack();
}
function snapshot() { return JSON.stringify({ items: S.items, extras: S.extras, checked: S.checked, bought: S.bought, learned: S.learned, pending: S.pending, barcodes: S.barcodes }); }
function restore(snap) { Object.assign(S, JSON.parse(snap)); persist(); render(); }
function withUndo(msg, fn) { const snap = snapshot(); fn(); persist(); render(); snackShow(msg, () => restore(snap)); }

// ---------- gorunum yardimcilari ----------
const unitTxt = (it) => (it.unit || 'adet');
const q = L.fmtQty;
const stp = (unit) => L.stepOf({ unit });
function pill(st) { return st === 'out' ? '<span class="pill p-out">Bitti</span>' : st === 'low' ? '<span class="pill p-low">Azalıyor</span>' : '<span class="pill p-var">Var</span>'; }
function head(title, sub, back) {
  return `<div class="head">${back ? `<button class="link" data-act="go" data-tab="${back[0]}">← ${esc(back[1])}</button>` : ''}<h1>${esc(title)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}</div>`;
}
const stepper = (act, id, val, extra = '') => `<div class="step"><button data-act="${act}-" data-id="${id}" ${extra} aria-label="Azalt">−</button><b>${val}</b><button data-act="${act}+" data-id="${id}" ${extra} aria-label="Artır">+</button></div>`;
const sw = (act, on, label) => `<button class="sw ${on ? 'on' : ''}" data-act="${act}" aria-pressed="${on}" aria-label="${esc(label)}"><i></i></button>`;
function nav() {
  const n = L.buyList(S.items, S.extras).length;
  const tab = U.tab;
  const on = (...t) => (t.includes(tab) ? 'on' : '');
  return `<div class="nav">
    <button class="${on('fridge', 'edit', 'settings', 'notif', 'match', 'check', 'insights')}" data-act="go" data-tab="fridge">🧊<span>Buzdolabım</span></button>
    <button class="${on('buy')}" data-act="go" data-tab="buy">📝<span>Alınacaklar</span>${n ? `<span class="badge">${n}</span>` : ''}</button>
    <button class="${on('shop', 'voice', 'scan')}" data-act="go" data-tab="shop">🛒<span>Aldıklarım</span></button>
    <button class="${on('menu')}" data-act="go" data-tab="menu">🍽️<span>Menü</span></button>
  </div>`;
}

// ---------- ekranlar ----------
function vOnboard() {
  return `<div class="screen">${head('Mutfak Stok', 'Buzdolabındakileri takip et, eksikleri haftalık bildirimle öğren.')}
  <div class="body">
    <div class="card"><div class="name">Nasıl başlamak istersin?</div><div class="sub">İstediğin zaman ürün ekleyip silebilirsin.</div></div>
    <button class="btn" data-act="ob-voice">🎤 Sesle kur: ne varsa söyle</button>
    <button class="btn2" data-act="ob-seed">Örnek stokla başla</button>
    <button class="btn2" data-act="ob-empty">Boş başla</button>
    <button class="link" data-act="restore">Yedekten geri yükle</button>
  </div></div>`;
}

function expiryBanner() {
  const l = L.expiringSoon(S.items, Date.now());
  if (!l.length) return '';
  return `<div class="warn"><b>Son kullanma yaklaşıyor</b><div style="margin-top:4px">${l.map((x) => esc(x.name) + ': ' + esc(x.label.replace('SKT ', ''))).join(' · ')}</div></div>`;
}

function backupBanner() {
  const st = S.settings;
  if (!S.items.length || !st.onboarded || !L.backupDue(st.lastBackupAt) || Date.now() < (st.backupSnoozeUntil || 0)) return '';
  const when = st.lastBackupAt ? Math.floor((Date.now() - Date.parse(st.lastBackupAt)) / 86400000) + ' gün önce' : 'hiç yedek alınmadı';
  return `<div class="warn"><b>Yedek zamanı</b> (${when}). Telefon kaybolursa stokun gitmesin.<div class="row" style="min-height:52px;gap:8px"><button class="btn" style="min-height:44px" data-act="export">Yedek al</button><button class="btn2" style="min-height:44px" data-act="backup-snooze">Sonra</button></div></div>`;
}

function vFridge() {
  const all = S.items.map((i) => ({ ...i, st: L.statusOf(i) }));
  const list = all.filter((i) => U.place === 'Tümü' || i.place === U.place);
  const nVar = all.filter((i) => i.st === 'var').length, nLow = all.filter((i) => i.st === 'low').length, nOut = all.filter((i) => i.st === 'out').length;
  const rows = list.map((i) => {
    const right = i.count
      ? `${stepper('qty', i.id, q(i.qty))}`
      : `<div class="seg">${['var', 'low', 'out'].map((s) => `<button class="${s} ${i.st === s ? 'on' : ''}" data-act="status" data-id="${i.id}" data-s="${s}">${s === 'var' ? 'Var' : s === 'low' ? 'Azalıyor' : 'Bitti'}</button>`).join('')}</div>`;
    const ex = L.expiryInfo(i, Date.now());
    const exPill = ex && ex.level !== 'ok' ? `<span class="pill ${ex.level === 'expired' ? 'p-out' : 'p-low'}">${esc(ex.label)}</span>` : '';
    return `<div class="card"><div class="row"><button class="grow" style="text-align:left;border:0;background:transparent;padding:0" data-act="edit" data-id="${i.id}"><div class="name">${esc(i.name)}</div><div class="sub">${esc(i.place)}${i.count ? ' · ' + q(i.qty) + ' ' + esc(unitTxt(i)) + ' · hedef ' + q(i.target) + ' · min ' + q(i.min) : ''}${ex && ex.level === 'ok' ? ' · ' + esc(ex.label) : ''}</div></button>${exPill}${i.count ? pill(i.st) : ''}</div><div class="row" style="min-height:52px;justify-content:flex-end">${right}</div></div>`;
  }).join('') || '<div class="card sub">Burada ürün yok.</div>';
  return `<div class="screen"><div class="head"><div class="row" style="min-height:44px"><h1 class="grow">Buzdolabım</h1><button class="chip" data-act="go" data-tab="settings" aria-label="Ayarlar">⚙️</button><button class="chip on" data-act="add">+ Ürün</button></div><p>${nVar} var · ${nLow} azalıyor · ${nOut} bitti</p></div>
  <div class="body">${expiryBanner()}${backupBanner()}<div class="row" style="min-height:48px;gap:8px"><button class="btn2" data-act="bc-open" data-mode="add" data-from="fridge">▥ Barkodla ekle</button><button class="btn2" data-act="bc-open" data-mode="remove" data-from="fridge">▥ Barkodla çıkar</button></div><div class="chips">${['Tümü', ...PLACES].map((p) => `<button class="chip ${U.place === p ? 'on' : ''}" data-act="place" data-p="${p}">${p}</button>`).join('')}</div>${rows}</div>
  <div class="foot"><button class="btn" data-act="check-start">Haftalık kontrol</button></div></div>`;
}

function vBuy() {
  const l = L.buyList(S.items, S.extras);
  const rows = l.map((x) => `<div class="card"><div class="row" style="min-height:48px"><div class="grow"><div class="name">${esc(x.name)}${x.count && x.need ? ` <span class="sub">· ${q(x.need)} ${esc(x.unit)}</span>` : ''}</div></div>${x.extra ? `<span class="pill p-x">Tek seferlik</span><button class="link" data-act="extra-del" data-id="${esc(x.id)}" aria-label="Sil">✕</button>` : `<span class="pill ${x.reason === 'Bitti' ? 'p-out' : 'p-low'}">${x.reason}</span>`}</div></div>`).join('');
  return `<div class="screen">${head('Alınacaklar', l.length ? l.length + ' ürün eksik' : 'Bu hafta eksik yok')}
  <div class="body">
    ${l.length ? rows : '<div class="card"><div class="name">Her şey tamam 🎉</div><div class="sub">Eksik ürün yok.</div></div>'}
    <div class="card"><div class="sub" style="margin-bottom:6px">Tek seferlik ürün (pil, poşet…)</div><div class="row" style="min-height:48px"><input type="text" id="extraIn" placeholder="Örn. pil" value="${esc(U.extraText)}" data-in="extraText"><button class="chip on" data-act="extra-add">Ekle</button></div></div>
    <button class="btn2" data-act="share-list">Listeyi paylaş</button>
    <button class="link" data-act="go" data-tab="notif">Haftalık bildirim: ${L.DAYS[S.settings.notifDay]} ${L.fmtTime(S.settings.notifMin)}</button>
  </div>
  <div class="foot"><button class="btn" data-act="go" data-tab="shop">Alışverişe çık</button></div></div>`;
}

function vShop() {
  const l = L.buyList(S.items, S.extras);
  const n = Object.keys(S.checked).filter((k) => S.checked[k]).length;
  const rows = l.map((x) => {
    const on = !!S.checked[x.id];
    const b = S.bought[x.id] != null ? S.bought[x.id] : x.need;
    return `<div class="card"><div class="row" style="min-height:52px"><button class="grow" style="text-align:left;border:0;background:transparent;padding:0;display:flex;gap:12px;align-items:center;min-height:52px" data-act="check" data-id="${esc(x.id)}" aria-pressed="${on}"><span style="font-size:22px">${on ? '☑' : '☐'}</span><span class="name">${esc(x.name)}${x.count && x.need ? ` <span class="sub">· ${q(x.need)} ${esc(x.unit)} lazım</span>` : ''}</span></button></div>${on && x.count ? `<div class="row" style="min-height:52px;justify-content:space-between"><span class="sub">Kaç ${esc(x.unit)} aldın?</span>${stepper('bought', x.id, q(b) + ' / ' + q(x.need))}</div>` : ''}</div>`;
  }).join('');
  return `<div class="screen">${head('Aldıklarım', 'Alışverişten dönünce aldıklarını işaretle')}
  <div class="body">
    <div class="row" style="min-height:48px;gap:8px"><button class="btn2" data-act="scan-open">📷 Fiş okut</button><button class="btn2" data-act="voice-open" data-from="shop">🎤 Sesle ekle</button></div>
    <button class="btn2" data-act="bc-open" data-mode="add" data-from="shop">▥ Barkodla ekle</button>
    ${rows || '<div class="card sub">Listede ürün yok. Sesle ya da fişle ekleyebilirsin.</div>'}
  </div>
  <div class="foot"><button class="btn" data-act="commit" ${n ? '' : 'disabled'}>Stoğa ekle (${n})</button></div></div>`;
}

function vMenu() {
  const m = S.menu || (S.menu = L.buildMenu(S.items, { seed: S.menuSeed, exclude: S.excluded }));
  const miss = L.menuMissing(m);
  const rows = m.map((d) => `<div class="row" style="border-top:1px solid var(--line);padding:6px 0;min-height:56px"><b style="min-width:38px;color:var(--g);font-size:14px">${d.day}</b><div class="grow"><div class="name">${esc(d.title)}</div><div class="sub">${d.ing.map((x) => esc(x.name)).join(', ')}</div></div><span class="sub">${d.ready ? 'Hepsi var' : d.missing.length + ' eksik'}</span><button class="link" style="min-width:44px" data-act="menu-ex" data-i="${m.indexOf(d)}" aria-label="${esc(d.title)} bir daha önerilmesin">🚫</button></div>`).join('');
  const exl = S.excluded.map((x, k) => `<div class="row" style="min-height:48px"><span class="grow">${esc(x)}</span><button class="link" data-act="menu-unex" data-i="${k}">Geri al</button></div>`).join('');
  return `<div class="screen">${head('Haftalık menü', 'Elindeki ürünlere göre bu hafta ne yapabileceğin')}
  <div class="body">
    <div class="card"><div style="font-size:14px;font-weight:700">Bu haftanın menüsü</div><div class="sub">${miss.length ? 'Menü için eksik: ' + esc(miss.join(', ')) : 'Her şey evde var.'}</div><div class="sub">${L.RECIPES.length} yemek arasından seçildi. Tuz, su, baharat evde var sayılır.</div>${rows}</div>
    <button class="btn" data-act="menu-new">Başka bir menü dene</button>
    <button class="btn2" data-act="menu-add" ${miss.length ? '' : 'disabled'}>Eksikleri Alınacaklar'a ekle</button>
    <button class="btn2" data-act="menu-share">Menüyü paylaş</button>
    ${S.excluded.length ? `<div class="card"><div style="font-size:14px;font-weight:700">Bir daha önerilmeyenler (${S.excluded.length})</div>${exl}</div>` : ''}
    <div class="sub">Sevmediğin yemeğin yanındaki 🚫 düğmesiyle onu menüden çıkarırsın.</div>
  </div></div>`;
}

function vSettings() {
  return `<div class="screen">${head('Ayarlar', '', ['fridge', 'Buzdolabım'])}
  <div class="body">
    <div class="card" style="padding:0 16px">
      <button class="row" style="width:100%;border:0;background:transparent;text-align:left" data-act="go" data-tab="notif"><span class="grow">Haftalık bildirim</span><span class="sub">${S.settings.notifOn ? L.DAYS[S.settings.notifDay] + ' ' + L.fmtTime(S.settings.notifMin) : 'Kapalı'}</span></button>
      <button class="row hr" style="width:100%;border:0;background:transparent;text-align:left;border-top:1px solid var(--line)" data-act="go" data-tab="insights"><span class="grow">Tüketim önerileri</span><span class="sub">›</span></button>
      <button class="row" style="width:100%;border:0;background:transparent;text-align:left;border-top:1px solid var(--line)" data-act="go" data-tab="match"><span class="grow">Ürün adı eşleştirme</span><span class="sub">${S.pending.length ? S.pending.length + ' bekliyor' : 'Hepsi eşleşti'}</span></button>
    </div>
    <div class="card"><div style="font-size:14px;font-weight:700">Yedekleme</div><div class="sub" style="margin:4px 0 8px">Son yedek: ${S.settings.lastBackupAt ? esc(new Date(S.settings.lastBackupAt).toLocaleDateString('tr-TR')) : 'henüz yok'}. Haftada bir yedek hatırlatılır. Yedeği paylaşma menüsünden Google Drive'a ya da kendine gönder. Sunucu gerekmez.</div><div class="row" style="min-height:52px;gap:8px"><button class="btn2" data-act="export">Dosyaya aktar</button><button class="btn2" data-act="restore">Geri yükle</button></div></div>
    <div class="card"><div style="font-size:14px;font-weight:700;margin-bottom:6px">Görünüm</div><div class="sub" style="margin-bottom:6px">Tema</div><div class="chips">${[['auto', 'Otomatik'], ['light', 'Açık'], ['dark', 'Koyu']].map(([v, l]) => `<button class="chip ${S.settings.theme === v ? 'on' : ''}" data-act="theme" data-v="${v}">${l}</button>`).join('')}</div><div class="sub" style="margin:12px 0 6px">Yazı boyutu</div><div class="chips">${[[1, 'Normal'], [1.15, 'Büyük'], [1.3, 'Çok büyük']].map(([v, l]) => `<button class="chip ${Number(S.settings.fontScale) === v ? 'on' : ''}" data-act="fs" data-v="${v}">${l}</button>`).join('')}</div></div>
    <button class="btn2" data-act="reset" style="color:#B3261E">Tüm verileri sil</button>
  </div></div>`;
}

function vNotif() {
  const s = S.settings;
  return `<div class="screen">${head('Haftalık bildirim', 'Eksikleri hangi gün ve saatte görmek istediğini seç.', ['settings', 'Ayarlar'])}
  <div class="body">
    <div class="card"><div class="row"><span class="grow">Bildirim açık</span>${sw('notif-toggle', s.notifOn, 'Bildirim')}</div></div>
    <div class="card"><div class="sub" style="margin-bottom:6px">Gün</div><div class="chips">${L.DAYS_SHORT.map((d, i) => `<button class="chip ${s.notifDay === i ? 'on' : ''}" data-act="notif-day" data-i="${i}">${d}</button>`).join('')}</div>
      <div class="sub" style="margin:12px 0 6px">Saat</div><div class="step"><button data-act="notif-t-" aria-label="30 dk geri">−</button><b style="min-width:70px">${L.fmtTime(s.notifMin)}</b><button data-act="notif-t+" aria-label="30 dk ileri">+</button></div></div>
    <button class="card" style="text-align:left;border:1px solid var(--line)" data-act="notif-preview"><div class="sub">Önizleme · dokununca Alınacaklar açılır</div><div class="name">🔔 Mutfak Stok</div><div>${esc(L.notifBody(S.items, S.extras))}</div></button>
    <div class="card"><div class="row"><span class="grow"><b>Haftalık kontrol hatırlatması</b><div class="sub">Buzdolabını saymayı unutma. Tüketim önerileri bu sayıma dayanır.</div></span>${sw('chk-toggle', s.checkOn, 'Kontrol hatırlatması')}</div>
      <div class="chips" style="margin-top:8px">${L.DAYS_SHORT.map((d, i) => `<button class="chip ${s.checkDay === i ? 'on' : ''}" data-act="chk-day" data-i="${i}">${d}</button>`).join('')}</div>
      <div class="step" style="margin-top:10px"><button data-act="chk-t-" aria-label="30 dk geri">−</button><b style="min-width:70px">${L.fmtTime(s.checkMin)}</b><button data-act="chk-t+" aria-label="30 dk ileri">+</button></div></div>
    <div class="card"><div class="row"><span class="grow"><b>Son kullanma uyarısı</b><div class="sub">Tarihi girilen ürünler için, bitmesine 2 gün kala sabah 09:00'da bildirim gelir.</div></span>${sw('exp-toggle', s.expOn !== false, 'Son kullanma uyarısı')}</div></div>
    <button class="btn2" data-act="notif-test">5 saniye sonra deneme bildirimi gönder</button>
    ${U.notifResult && U.notifResult.ok === false ? `<div class="err">Bildirim kurulamadı${U.notifResult.reason === 'izin' ? ': bildirim izni verilmemiş. Telefon ayarlarından Mutfak Stok için bildirimlere izin ver.' : '.'}</div>` : ''}
    <div class="sub">Bildirim, uygulamayı en son kullandığındaki eksikleri gösterir. Dokununca güncel liste açılır.</div>
  </div></div>`;
}

function vCheck() {
  const it = S.items[S.checkIdx];
  if (!it) return `<div class="screen">${head('Haftalık kontrol', 'Ürün yok')}<div class="body"><div class="card">Önce ürün ekle.</div></div></div>`;
  const n = S.items.length, pct = Math.round((S.checkIdx / n) * 100);
  const cur = U.checkQty != null ? U.checkQty : it.qty;
  const body = it.count
    ? `<div class="big">${q(cur)}</div><div class="sub">${esc(it.unit)} kaldı (en son: ${q(it.weekStart)})</div>${stepper('cq', it.id, q(cur))}<button class="btn" data-act="check-next">Sonraki</button>`
    : `<div class="sub">Ne durumda?</div><div class="chips" style="justify-content:center">${['var', 'low', 'out'].map((s) => `<button class="chip" style="min-width:96px" data-act="check-ans" data-s="${s}">${s === 'var' ? 'Var' : s === 'low' ? 'Azalıyor' : 'Bitti'}</button>`).join('')}</div>`;
  return `<div class="screen"><div class="head"><button class="link" data-act="go" data-tab="fridge">← Çık</button><h1>Haftalık kontrol</h1><p>${S.checkIdx + 1} / ${n}</p><div class="bar"><i style="width:${pct}%"></i></div></div>
  <div class="body center"><h2 style="margin:0;font-size:26px">${esc(it.name)}</h2>${body}</div></div>`;
}

function vInsights() {
  const rows = L.insights(S.items, S.dismissed);
  const html = rows.map((r) => `<div class="card"><div class="name">${esc(r.name)}</div><div class="sub">Bu hafta ${q(r.used)} ${esc(r.unit)} · ortalama ${q(r.avg)} · hedef ${q(r.target)}</div>${r.suggest ? `<div style="margin:8px 0 4px">${esc(r.name)} için haftada ~${q(r.avg)} ${esc(r.unit)} tüketiyorsun. Hedefi ${q(r.sug)} yapalım mı?</div><div class="row" style="min-height:52px;gap:8px"><button class="btn" style="min-height:44px" data-act="ins-apply" data-id="${r.id}" data-v="${r.sug}">Hedefi ${q(r.sug)} yap</button><button class="btn2" style="min-height:44px" data-act="ins-skip" data-id="${r.id}">Şimdilik değil</button></div>` : '<div class="pill p-var" style="display:inline-block;margin-top:6px">Hedef uygun</div>'}</div>`).join('') || '<div class="card sub">Henüz tüketim verisi yok. Haftalık kontrol yaptıkça burada görünür.</div>';
  return `<div class="screen">${head('Haftalık özet', 'Tüketimine göre hedef önerileri', ['fridge', 'Buzdolabım'])}<div class="body">${html}</div><div class="foot"><button class="btn" data-act="go" data-tab="buy">Alınacaklara git</button></div></div>`;
}

function vMatch() {
  const prods = S.items.map((i) => {
    const ls = S.learned.filter((l) => l.name === i.name).map((l) => l.raw + ' (öğrenildi)');
    const parts = [...(L.BASE_ALIASES[i.name] ? [L.BASE_ALIASES[i.name].slice(0, 3).join(' · ').toUpperCase()] : []), ...ls];
    return `<div style="padding:10px 0;border-top:1px solid var(--line)"><div class="name">${esc(i.name)}</div><div class="sub">${esc(parts.join(' · ') || 'Takma ad yok, ürün adıyla eşleşir')}</div></div>`;
  }).join('');
  const pend = S.pending.map((p, k) => `<div style="padding:8px 0;border-top:1px solid var(--amberbd)"><div class="name">Fişte: ${esc(p.raw)}</div><div class="row" style="min-height:52px;gap:8px"><select data-in="pick" data-k="${k}">${S.items.map((i) => `<option value="${i.id}" ${(U.pendingPick[k] != null ? U.pendingPick[k] == i.id : (p.sug === i.name)) ? 'selected' : ''}>${esc(i.name)}</option>`).join('')}</select></div><div class="row" style="min-height:48px;gap:8px"><button class="btn" style="min-height:44px" data-act="pend-link" data-k="${k}">Bağla</button><button class="btn2" style="min-height:44px" data-act="pend-skip" data-k="${k}">Mutfak dışı</button></div><button class="link" data-act="pend-new" data-k="${k}">+ Yeni ürün olarak ekle</button></div>`).join('');
  return `<div class="screen">${head('Ürün adı eşleştirme', 'Fiş ve ses adları ürünlerinle eşleşir. Büyük/küçük harf, Türkçe karakter, ölçü farkı yok sayılır.', ['settings', 'Ayarlar'])}
  <div class="body">${S.pending.length ? `<div class="warn"><b>Eşleşmeyen adlar</b>${pend}</div>` : ''}<div class="card" style="padding:4px 16px">${prods}</div></div></div>`;
}

function vEdit() {
  const e = U.edit;
  return `<div class="screen">${head(e.id == null ? 'Yeni ürün' : 'Ürünü düzenle', '', ['fridge', 'Buzdolabım'])}
  <div class="body">
    <div class="card"><div class="sub" style="margin-bottom:6px">Ürün adı</div><input type="text" id="editName" value="${esc(e.name)}" data-in="editName" placeholder="Örn. Süt"></div>
    <div class="card"><div class="sub" style="margin-bottom:6px">Nerede duruyor?</div><div class="chips">${PLACES.map((p) => `<button class="chip ${e.place === p ? 'on' : ''}" data-act="e-place" data-p="${p}">${p}</button>`).join('')}</div></div>
    <div class="card"><div class="sub" style="margin-bottom:6px">Son kullanma tarihi (isteğe bağlı)</div><div class="row" style="min-height:48px"><input type="date" id="editExp" data-in="editExp" value="${esc(e.expiry || '')}" aria-label="Son kullanma tarihi"><button class="chip" data-act="e-exp-clear">Temizle</button></div></div>
    <div class="card"><div class="row"><span class="grow">Sayılabilir (adet, şişe, kap…)</span>${sw('e-count', e.count, 'Sayılabilir')}</div></div>
    ${e.count ? `<div class="card"><div class="sub" style="margin-bottom:6px">Birim (kilogram ve litrede yarım adımlarla)</div><div class="chips" style="margin-bottom:8px">${[...L.UNITS, ...(L.UNITS.includes(e.unit) ? [] : [e.unit])].map((u) => `<button class="chip ${e.unit === u ? 'on' : ''}" data-act="e-unit" data-u="${esc(u)}">${esc(u)}</button>`).join('')}</div><div class="row"><span class="grow">Hedef miktar</span>${stepper('e-target', 0, q(e.target))}</div><div class="row"><span class="grow">Minimum (altında listeye girer)</span>${stepper('e-min', 0, q(e.min))}</div></div>` : '<div class="sub">Sayılamayan ürünlerde Var / Azalıyor / Bitti seçilir.</div>'}
  </div>
  <div class="foot"><button class="btn" data-act="e-save">Kaydet</button>${e.id != null ? '<button class="btn2" style="color:#B3261E" data-act="e-del">Ürünü sil</button>' : ''}</div></div>`;
}

function vVoice() {
  const v = U.voice;
  const errs = {
    3: ['Mikrofon izni verilmemiş', 'Sesle ekleme için mikrofona izin vermen gerekir. Telefon ayarlarından izin verebilir ya da aşağıya yazarak ekleyebilirsin.', 'İzin ver'],
    4: ['İnternet bağlantısı yok', 'Konuşmayı yazıya çevirmek için internet gerekebilir. Bağlantı gelince tekrar dene ya da aşağıya yazarak ekle.', 'Tekrar dene'],
    5: ['Ses tanıma bulunamadı', 'Bu telefonda ses tanıma servisi görünmüyor. Aşağıya yazarak ekleyebilirsin.', 'Tekrar dene']
  };
  let main = '';
  if (v.step === 0 || v.step === 1) {
    main = `<div class="card sub">Örnek: “yumurta 10 tane minimum 5, süt 3 şişe, domates bitti, tavuk göğsü azalıyor”</div>
      <button class="mic ${v.step === 1 ? 'live' : ''}" data-act="${v.step === 1 ? 'voice-stop' : 'voice-start'}">${v.step === 1 ? '⏹ Bitir' : '🎤 Konuş'}</button>
      <div class="card" style="min-height:60px">${v.text ? esc(v.text) : '<span class="sub">Konuştukların burada görünür</span>'}</div>`;
  } else if (v.step === 2) {
    const rows = v.parsed.map((p) => `<div class="card"><div class="name">${esc(p.name)} ${p.isNew ? '<span class="pill p-low">Yeni ürün</span>' : ''}</div><div class="sub">${[p.qty != null ? q(p.qty) + ' ' + (p.unit || (p.item && p.item.unit) || 'adet') : '', p.min != null ? 'minimum ' + q(p.min) : '', p.status ? { out: 'bitti', low: 'azalıyor', var: 'var' }[p.status] : ''].filter(Boolean).join(' · ') || 'değişiklik yok'}</div></div>`).join('');
    main = `<div class="sub">“${esc(v.text)}”</div>${rows || '<div class="card">Hiçbir ürün anlaşılamadı. Tekrar dene.</div>'}`;
  } else {
    const [t, b, f] = errs[v.step];
    main = `<div class="err"><b>${t}</b><div style="margin-top:6px">${b}</div></div><button class="btn" data-act="voice-start">${f}</button>`;
  }
  const typed = (v.step === 0 || v.step >= 3) ? `<div class="card"><div class="sub" style="margin-bottom:6px">Ya da yaz</div><div class="row" style="min-height:48px"><input type="text" id="typedIn" data-in="typed" value="${esc(U.typed)}" placeholder="yumurta 10 tane, süt 3 şişe"><button class="chip on" data-act="voice-typed">Çöz</button></div></div>` : '';
  const foot = v.step === 2
    ? `<button class="btn" data-act="voice-apply" ${v.parsed.length ? '' : 'disabled'}>Uygula (${v.parsed.length})</button><button class="btn2" data-act="voice-retry">Tekrar söyle</button>`
    : `<button class="btn2" data-act="voice-close">${v.from === 'onboard' ? 'Atla' : 'Vazgeç'}</button>`;
  return `<div class="screen">${head(v.from === 'onboard' ? 'Sesle kur' : 'Sesle ekle', v.from === 'onboard' ? 'Buzdolabındakileri söyle, uygulama ürün listesini kursun.' : '')}<div class="body">${main}${typed}</div><div class="foot">${foot}</div></div>`;
}

function vScan() {
  const sc = U.scan || { state: 'idle' };
  let body = '', foot = '', title = 'Fiş okut', sub = 'Fotoğraf telefonda okunur ve hemen silinir.';
  if (sc.state === 'idle') {
    body = '<div class="card"><div class="name">Fişi düz tut, ışığı artır.</div><div class="sub">İnternet gerekmez. Fotoğraf okunduktan sonra telefondan silinir.</div></div>';
    if (!N.isNative()) body += '<div class="card"><div class="sub" style="margin-bottom:6px">Deneme: fiş metnini buraya yapıştır (telefonda kamera kullanılır)</div><textarea id="scanPaste" data-in="scanPaste" rows="7" style="width:100%;border:1px solid var(--bd);border-radius:12px;padding:10px;font:inherit;background:var(--card);color:var(--ink)" placeholder="DOMATES KG 29,90&#10;SUT 1L 30,00&#10;TOPLAM 59,90">' + esc(U.scanPaste || '') + '</textarea><button class="btn" style="margin-top:8px" data-act="scan-paste">Metni oku</button></div>';
    foot = '<button class="btn" data-act="scan-go">📷 Fotoğraf çek</button><button class="btn2" data-act="go" data-tab="shop">Vazgeç</button>';
  } else if (sc.state === 'fail') {
    title = 'Fiş okunamadı'; sub = 'Fiş net görünmüyor. Düz tut, ışığı artır, tekrar çek.';
    body = '<div class="err">Fiş okunamadı. Ürünleri Aldıklarım ekranından elle işaretleyebilirsin.</div>';
    foot = '<button class="btn" data-act="scan-go">Tekrar çek</button><button class="btn2" data-act="go" data-tab="shop">Elle işaretle</button>';
  } else if (sc.state === 'busy') {
    title = 'Fiş okunuyor'; body = '<div class="card">Biraz bekle…</div>';
  } else {
    const rows = sc.rows;
    const nm = rows.filter((r) => r.kind === 'match').length, nx = rows.filter((r) => r.kind === 'miss').length, ns = rows.filter((r) => r.kind === 'skip').length;
    title = sc.partial ? 'Fiş kısmen okundu' : 'Fiş okundu';
    sub = `${nm} ürün eşleşti, ${nx} eşleşmedi, ${ns} satır ürün değil. Fotoğraf telefonda okundu ve silindi.`;
    body = (sc.partial ? '<div class="warn">Fişin alt kısmı okunamamış olabilir. Okunan satırları kullanabilir, kalanını elle işaretleyebilir ya da fişi tekrar çekebilirsin.</div>' : '') +
      rows.map((r) => `<div class="card"><div class="sub">Fişte: ${esc(r.raw)}</div>${r.kind === 'match' ? `<div class="name">${esc(r.name)}${r.qty > 1 ? ' · ' + r.qty : ''} <span class="sub" style="color:var(--gd);font-weight:700">· Eşleşti</span></div>` : r.kind === 'skip' ? `<div style="color:var(--muted)">${esc(r.reason)}</div>` : `<div style="color:var(--amberink);font-weight:500">Eşleşmedi · <button class="link" data-act="go" data-tab="match">Ürüne bağla</button> · <button class="link" data-act="scan-new" data-r="${esc(r.raw)}">Yeni ürün</button></div>`}</div>`).join('');
    foot = `<button class="btn" data-act="scan-apply" ${nm ? '' : 'disabled'}>Alınanlara işaretle (${nm})</button>${sc.partial ? '<button class="btn2" data-act="scan-go">Tekrar çek</button>' : ''}<button class="btn2" data-act="go" data-tab="shop">Vazgeç</button>`;
  }
  return `<div class="screen">${head(title, sub)}<div class="body">${body}</div><div class="foot">${foot}</div></div>`;
}


function vBarcode() {
  const b = U.bc, add = b.mode === 'add';
  const errs = { modul: ['Tarayıcı bileşeni hazır değil', 'Google\'ın barkod bileşeni indiriliyor olabilir. Birkaç saniye sonra tekrar dene. İnternet gerekebilir.'], yok: ['Barkod okuma bulunamadı', 'Bu cihazda barkod okuma görünmüyor. Barkod numarasını elle yazabilirsin.'], bos: ['Geçerli bir barkod yaz', 'Barkodun altındaki rakamları yaz (en az 4 hane).'] };
  const err = b.err ? `<div class="err"><b>${errs[b.err][0]}</b><div style="margin-top:6px">${errs[b.err][1]}</div></div>` : '';
  let main;
  if (b.unknown) {
    const opts = S.items.slice().sort((x, y) => x.name.localeCompare(y.name, 'tr')).map((i) => `<option value="${i.id}" ${String(U.bcPick) === String(i.id) ? 'selected' : ''}>${esc(i.name)}</option>`).join('');
    main = `<div class="card"><div class="name">Bu barkodu tanımıyorum</div><div class="sub" style="margin-bottom:10px">${esc(b.unknown)} · Bir kere bağla, bir daha kendisi tanısın.</div>
      <select data-in="bcPick" aria-label="Mevcut ürün"><option value="">Mevcut ürünü seç…</option>${opts}</select>
      <button class="btn" style="margin-top:8px" data-act="bc-link" ${U.bcPick ? '' : 'disabled'}>Bu ürüne bağla</button></div>
      <div class="card"><div class="name">Ya da yeni ürün</div><input type="text" data-in="bcNewName" value="${esc(U.bcNewName)}" placeholder="Örn. Süt" style="margin:8px 0">
      <div class="chips"><button class="chip ${U.bcNewCount ? 'on' : ''}" data-act="bc-count" data-v="1">Sayılır (adet)</button><button class="chip ${U.bcNewCount ? '' : 'on'}" data-act="bc-count" data-v="0">Var/Azalıyor/Bitti</button></div>
      <button class="btn" style="margin-top:8px" data-act="bc-newitem">Yeni ürün olarak ekle</button></div>
      <button class="btn2" data-act="bc-skip">Atla</button>`;
  } else {
    const typed = N.isNative() ? '' : `<div class="card"><div class="sub" style="margin-bottom:6px">Deneme: barkod numarasını yaz (telefonda kamera okur)</div><div class="row" style="min-height:48px"><input type="text" inputmode="numeric" id="bcTypedIn" data-in="bcTyped" value="${esc(U.bcTyped)}" placeholder="8690504000012"><button class="chip on" data-act="bc-typed">Oku</button></div></div>`;
    const log = b.log.length ? `<div class="card"><div style="font-size:14px;font-weight:700;margin-bottom:4px">Bu oturumda</div>${b.log.map((l) => `<div class="row" style="min-height:40px"><span class="grow">${esc(l)}</span></div>`).join('')}</div>` : '';
    const nrow = `<div class="card"><div class="row" style="min-height:52px"><span class="grow">Kaç adet?<div class="sub">Aynı ürünü birden fazla aldıysan ya da kullandıysan. Sayılmayan üründe etkisi yok.</div></span>${stepper('bc-n', 0, b.n)}</div></div>`;
    const exp = b.last && add ? `<div class="card"><div class="name">${esc(b.last.name)}: son kullanma tarihi</div><div class="sub" style="margin-bottom:8px">İsteğe bağlı. Tarihe yaklaşınca haber verilir.</div><div class="row" style="min-height:48px"><input type="date" id="bcExp" data-in="bcExp" value="${esc(U.bcExp || '')}" aria-label="Son kullanma tarihi"><button class="chip on" data-act="bc-exp-save">Kaydet</button><button class="chip" data-act="bc-exp-skip" aria-label="Geç">✕</button></div></div>` : '';
    main = `${err}${exp}${nrow}<button class="mic ${add ? '' : 'live'}" data-act="bc-scan" style="width:140px;height:140px;border-radius:70px">▥<br>Barkodu<br>okut</button>${typed}${log}`;
  }
  const seg = `<div class="chips" style="margin-bottom:4px"><button class="chip ${add ? 'on' : ''}" data-act="bc-mode" data-mode="add">➕ Ekle</button><button class="chip ${add ? '' : 'on'}" data-act="bc-mode" data-mode="remove">➖ Çıkar</button></div>`;
  return `<div class="screen">${head('Barkod okut', add ? 'Aldığın ürünün barkodunu okut: stoğa eklenir.' : 'Kullandığın ürünün barkodunu okut: stoktan düşer.')}<div class="body">${seg}${main}</div><div class="foot"><button class="btn2" data-act="bc-close">Bitti</button></div></div>`;
}

function bcApply(id, code) {
  const snap = snapshot();
  const r = L.applyBarcode(S.items, id, U.bc.mode, U.bc.n);
  S.items = r.items; S.menu = null; persist();
  U.bc.unknown = null; U.bc.err = null; U.bc.n = 1;
  if (r.changed) {
    U.bc.log.unshift(r.label);
    if (U.bc.mode === 'add') { const it = itemBy(id); U.bc.last = { id: it.id, name: it.name }; U.bcExp = it.expiry || ''; } else U.bc.last = null;
    render();
    snackShow(r.label, () => { restore(snap); U.bc.log.shift(); render(); });
  } else { render(); snackShow(r.label); }
}
function bcHandle(raw) {
  const code = L.normBarcode(raw);
  if (!code) { U.bc.err = 'bos'; render(); return; }
  const id = S.barcodes[code];
  if (id != null && S.items.some((i) => String(i.id) === String(id))) { U.bcTyped = ''; bcApply(id, code); }
  else { U.bc.unknown = code; U.bc.err = null; U.bcPick = ''; U.bcNewName = ''; render(); }
}

const VIEWS = { onboard: vOnboard, fridge: vFridge, buy: vBuy, shop: vShop, menu: vMenu, settings: vSettings, notif: vNotif, check: vCheck, insights: vInsights, match: vMatch, edit: vEdit, voice: vVoice, scan: vScan, barcode: vBarcode };

let lastTab = null;
function render() {
  applyView();
  const app = document.getElementById('app');
  const showNav = !['onboard', 'edit', 'voice', 'scan', 'check', 'barcode'].includes(U.tab);
  // Ayni ekranda yeniden cizerken kaydirma konumu korunur (aksi halde liste basa atlar).
  const prev = app.querySelector('.body');
  const keep = prev && lastTab === U.tab ? prev.scrollTop : 0;
  app.innerHTML = VIEWS[U.tab]() + (showNav ? nav() : '');
  const cur = app.querySelector('.body');
  if (cur && keep) cur.scrollTop = keep;
  lastTab = U.tab;
  renderSnack();
  document.body.dataset.tab = U.tab;
}
function renderSnack() {
  const el = document.getElementById('snack');
  if (!U.snack) { el.hidden = true; return; }
  el.hidden = false;
  el.innerHTML = `<span>${esc(U.snack)}</span>${U.undo ? '<button data-act="undo">Geri al</button>' : ''}`;
}

// ---------- islemler ----------
function addItemFromRaw(raw) {
  const cleaned = L.cleanRaw(raw).join(' ') || raw;
  const name = L.titleCase(cleaned);
  let it = S.items.find((i) => L.normalize(i.name) === L.normalize(name));
  if (!it) { it = L.newItem({ id: L.nextId(S.items), name, place: 'Kiler', count: false }); S.items = [...S.items, it]; }
  if (!S.learned.some((l) => L.normalize(l.raw) === L.normalize(raw))) S.learned = [...S.learned, { raw, name: it.name }];
  return it.name;
}
const itemBy = (id) => S.items.find((i) => String(i.id) === String(id));
const upd = (id, fn) => { S.items = S.items.map((i) => (String(i.id) === String(id) ? fn(i) : i)); };

async function startVoice() {
  U.voice.step = 1; U.voice.text = ''; render();
  try {
    U.recog = await N.listen((t) => { U.voice.text = t; const el = document.querySelector('.card[style*="min-height:60px"]'); if (el) el.textContent = t; });
  } catch (e) {
    U.voice.step = e.code === 'mic' ? 3 : e.code === 'net' ? 4 : 5; render();
  }
}
async function stopVoice() {
  const text = U.recog ? await U.recog.stop() : U.voice.text;
  U.recog = null;
  finishVoice(text || U.voice.text);
}
function finishVoice(text) {
  const parsed = L.parseVoice(text, S.items, S.learned);
  U.voice.text = text; U.voice.parsed = parsed; U.voice.step = 2; render();
}

function processReceipt(text) {
  const rows = L.parseReceipt(text, S.items, S.learned);
  if (rows.filter((r) => r.kind !== 'skip').length < 1) { U.scan = { state: 'fail' }; return; }
  const hasTotal = /toplam/i.test(L.normalize(text));
  U.scan = { state: 'done', rows, partial: !hasTotal, text };
  for (const m of rows.filter((r) => r.kind === 'miss')) if (!S.pending.some((p) => L.normalize(p.raw) === L.normalize(m.raw))) S.pending.push({ raw: m.raw, sug: '' });
  persist();
}

const ACTIONS = {
  go: (d) => { if (d.tab === 'buy' || d.tab === 'fridge') U.scan = null; go(d.tab); },
  place: (d) => { U.place = d.p; render(); },
  'qty-': (d) => { upd(d.id, (i) => ({ ...i, qty: Math.max(0, L.r2(i.qty - L.stepOf(i))), owed: 0 })); persist(); render(); },
  'qty+': (d) => { upd(d.id, (i) => { const n = L.r2(i.qty + L.stepOf(i)); return { ...i, qty: n, weekStart: Math.max(i.weekStart, n), owed: 0, expiry: L.freshExpiry(i) }; }); persist(); render(); },
  status: (d) => { upd(d.id, (i) => ({ ...i, status: d.s, expiry: d.s === 'var' ? L.freshExpiry(i) : i.expiry })); persist(); render(); },
  add: () => go('edit', { edit: { id: null, name: '', place: 'Buzdolabı', count: true, unit: 'adet', target: 6, min: 3, expiry: '' } }),
  edit: (d) => { const i = itemBy(d.id); go('edit', { edit: { id: i.id, name: i.name, place: i.place, count: i.count, unit: i.unit, target: i.target || 6, min: i.min != null ? i.min : 3, expiry: i.expiry || '' } }); },
  'e-exp-clear': () => { U.edit.expiry = ''; render(); },
  'e-place': (d) => { U.edit.place = d.p; render(); },
  'e-count': () => { U.edit.count = !U.edit.count; render(); },
  'e-unit': (d) => { U.edit.unit = d.u; render(); },
  'e-target-': () => { const s = stp(U.edit.unit); U.edit.target = Math.max(s, L.r2(U.edit.target - s)); U.edit.min = Math.min(U.edit.min, U.edit.target); render(); },
  'e-target+': () => { U.edit.target = L.r2(U.edit.target + stp(U.edit.unit)); render(); },
  'e-min-': () => { U.edit.min = Math.max(0, L.r2(U.edit.min - stp(U.edit.unit))); render(); },
  'e-min+': () => { U.edit.min = Math.min(U.edit.target, L.r2(U.edit.min + stp(U.edit.unit))); render(); },
  'e-save': () => {
    const e = U.edit; const name = (e.name || '').trim();
    if (!name) { snackShow('Ürün adını yaz'); return; }
    if (e.id == null) {
      if (S.items.some((i) => L.normalize(i.name) === L.normalize(name))) { snackShow('Bu ürün zaten var'); return; }
      S.items = [...S.items, L.newItem({ id: L.nextId(S.items), name: L.titleCase(name), place: e.place, count: e.count, unit: e.unit, target: e.count ? e.target : 0, min: e.min, expiry: L.normExpiry(e.expiry) || null })];
    } else {
      upd(e.id, (i) => ({ ...i, name: L.titleCase(name), place: e.place, count: e.count, unit: e.unit || 'adet', target: e.count ? e.target : 0, min: e.count ? e.min : 0, expiry: L.normExpiry(e.expiry) || null, qty: e.count ? (i.count ? i.qty : e.target) : 0, weekStart: e.count ? (i.count ? i.weekStart : e.target) : 0 }));
    }
    persist(); go('fridge'); snackShow('Kaydedildi');
  },
  'e-del': () => { const id = U.edit.id; withUndo('Ürün silindi', () => { S.items = S.items.filter((i) => i.id !== id); }); go('fridge'); },
  'extra-add': () => {
    const t = (U.extraText || '').trim(); if (!t) return;
    S.extras = [...S.extras, { id: 'x' + Date.now(), name: L.titleCase(t) }]; U.extraText = ''; persist(); render();
  },
  'extra-del': (d) => withUndo('Silindi', () => { S.extras = S.extras.filter((e) => String(e.id) !== String(d.id)); }),
  'share-list': async () => { const l = L.buyList(S.items, S.extras); await N.shareText('Alınacaklar', 'Alınacaklar\n\n' + l.map((x) => '• ' + x.name + (x.count && x.need ? ' (' + x.need + ' ' + x.unit + ')' : '')).join('\n')); },
  check: (d) => { S.checked = { ...S.checked, [d.id]: !S.checked[d.id] }; persist(); render(); },
  'bought-': (d) => { const l = L.buyList(S.items, S.extras).find((x) => String(x.id) === String(d.id)); const cur = S.bought[d.id] != null ? S.bought[d.id] : l.need; S.bought = { ...S.bought, [d.id]: Math.max(0, L.r2(cur - stp(itemBy(d.id).unit))) }; persist(); render(); },
  'bought+': (d) => { const l = L.buyList(S.items, S.extras).find((x) => String(x.id) === String(d.id)); const cur = S.bought[d.id] != null ? S.bought[d.id] : l.need; S.bought = { ...S.bought, [d.id]: L.r2(cur + stp(itemBy(d.id).unit)) }; persist(); render(); },
  commit: () => {
    const snap = snapshot();
    const r = L.commitShopping(S.items, S.extras, S.checked, S.bought);
    S.items = r.items; S.extras = r.extras; S.checked = {}; S.bought = {}; S.menu = null; persist(); render();
    snackShow(r.partial ? 'Stoğa eklendi. Eksik kalanlar listede.' : 'Stoğa eklendi', () => restore(snap));
  },
  undo: () => { const u = U.undo; U.snack = null; U.undo = null; if (u) u(); renderSnack(); },
  // menu
  'menu-new': () => { S.menuSeed += 3; S.menu = null; persist(); render(); },
  'menu-add': () => {
    const miss = L.menuMissing(S.menu);
    const have = new Set(L.buyList(S.items, S.extras).map((x) => L.normalize(x.name)));
    const toAdd = miss.filter((m) => { const it = L.matchProduct(m, S.items, S.learned); return !(it ? have.has(L.normalize(it.name)) : have.has(L.normalize(m))); });
    const adds = []; for (const m of toAdd) { const it = L.matchProduct(m, S.items, S.learned); if (it) { /* stokta var ama listede degil: tek seferlik */ } adds.push({ id: 'x' + Date.now() + adds.length, name: L.titleCase(m) }); }
    withUndo(adds.length ? adds.length + ' ürün Alınacaklar’a eklendi' : 'Eksikler zaten listede', () => { S.extras = [...S.extras, ...adds]; });
  },
  'menu-ex': (d) => { const title = S.menu[parseInt(d.i, 10)].title; const snap = snapshot(); const prevEx = [...S.excluded]; S.excluded = [...S.excluded, title]; S.menu = null; persist(); render(); snackShow(title + ' bir daha önerilmeyecek', () => { S.excluded = prevEx; S.menu = null; persist(); render(); }); },
  'menu-unex': (d) => { S.excluded = S.excluded.filter((_, k) => String(k) !== String(d.i)); S.menu = null; persist(); render(); },
  'menu-share': async () => { await N.shareText('Haftalık menü', L.menuShareText(S.menu)); },
  // haftalik kontrol
  'check-start': () => { S.checkIdx = 0; U.checkQty = null; persist(); go('check'); },
  'cq-': () => { const it = S.items[S.checkIdx]; U.checkQty = Math.max(0, L.r2((U.checkQty != null ? U.checkQty : it.qty) - L.stepOf(it))); render(); },
  'cq+': () => { const it = S.items[S.checkIdx]; U.checkQty = L.r2((U.checkQty != null ? U.checkQty : it.qty) + L.stepOf(it)); render(); },
  'check-next': () => { const it = S.items[S.checkIdx]; const q = U.checkQty != null ? U.checkQty : it.qty; upd(it.id, (i) => L.applyWeeklyCount(i, q)); advanceCheck(); },
  'check-ans': (d) => { const it = S.items[S.checkIdx]; upd(it.id, (i) => ({ ...i, status: d.s })); advanceCheck(); },
  'ins-apply': (d) => { upd(d.id, (i) => L.applyTarget(i, parseInt(d.v, 10))); persist(); render(); snackShow('Hedef güncellendi'); },
  'ins-skip': (d) => { S.dismissed = { ...S.dismissed, [d.id]: true }; persist(); render(); },
  // bildirim
  'notif-toggle': () => { S.settings.notifOn = !S.settings.notifOn; persist(); render(); },
  'notif-day': (d) => { S.settings.notifDay = parseInt(d.i, 10); persist(); render(); },
  'notif-t-': () => { S.settings.notifMin = (S.settings.notifMin - 30 + 1440) % 1440; persist(); render(); },
  'notif-t+': () => { S.settings.notifMin = (S.settings.notifMin + 30) % 1440; persist(); render(); },
  'exp-toggle': () => { S.settings.expOn = S.settings.expOn === false; persist(); render(); },
  'chk-toggle': () => { S.settings.checkOn = !S.settings.checkOn; persist(); render(); },
  'chk-day': (d) => { S.settings.checkDay = parseInt(d.i, 10); persist(); render(); },
  'chk-t-': () => { S.settings.checkMin = (S.settings.checkMin - 30 + 1440) % 1440; persist(); render(); },
  'chk-t+': () => { S.settings.checkMin = (S.settings.checkMin + 30) % 1440; persist(); render(); },
  'notif-preview': () => go('buy'),
  'notif-test': async () => { const r = await N.testNotification(L.notifBody(S.items, S.extras)); U.notifResult = r; render(); if (r.ok) snackShow('5 saniye içinde bildirim gelecek'); },
  // ses
  'voice-open': (d) => { U.voice = { step: 0, text: '', parsed: [], from: d.from || 'shop' }; U.typed = ''; go('voice'); },
  'ob-voice': () => { U.voice = { step: 0, text: '', parsed: [], from: 'onboard' }; U.typed = ''; go('voice'); },
  'voice-start': startVoice,
  'voice-stop': stopVoice,
  'voice-typed': () => { if (U.typed.trim()) finishVoice(U.typed.trim()); },
  'voice-retry': () => { U.voice = { ...U.voice, step: 0, text: '', parsed: [] }; render(); },
  'voice-close': () => { if (U.voice.from === 'onboard') { finishOnboard(); } else go(U.voice.from === 'shop' ? 'shop' : 'fridge'); },
  'voice-apply': () => {
    const r = L.applyVoice(S.items, U.voice.parsed);
    const snap = snapshot();
    S.items = r.items; S.menu = null; persist();
    if (U.voice.from === 'onboard') { finishOnboard(); snackShow(r.changed.length + ' ürün eklendi'); }
    else { go(U.voice.from === 'shop' ? 'shop' : 'fridge'); snackShow(r.changed.length + ' ürün güncellendi', () => restore(snap)); }
  },
  // barkod
  'bc-open': (d) => { U.bc = { mode: d.mode === 'remove' ? 'remove' : 'add', log: [], unknown: null, err: null, from: d.from || 'fridge', n: 1, last: null }; U.bcExp = ''; U.bcTyped = ''; go('barcode'); },
  'bc-close': () => { const f = U.bc && U.bc.from; U.bc = null; go(f === 'shop' ? 'shop' : 'fridge'); },
  'bc-mode': (d) => { U.bc.mode = d.mode === 'remove' ? 'remove' : 'add'; U.bc.last = null; render(); },
  'bc-n-': () => { U.bc.n = Math.max(1, U.bc.n - 1); render(); },
  'bc-n+': () => { U.bc.n = Math.min(99, U.bc.n + 1); render(); },
  'bc-exp-save': () => {
    const e = L.normExpiry(U.bcExp), l = U.bc.last;
    if (!e || !l) { snackShow('Tarihi seç'); return; }
    upd(l.id, (i) => ({ ...i, expiry: e })); U.bc.last = null; persist(); render(); snackShow(l.name + ': ' + L.fmtDate(e) + ' kaydedildi');
  },
  'bc-exp-skip': () => { U.bc.last = null; render(); },
  'bc-scan': async () => {
    U.bc.err = null;
    try { const c = await N.scanBarcode(); if (c) bcHandle(c); else render(); }
    catch (e) { U.bc.err = e && e.code === 'modul' ? 'modul' : 'yok'; render(); }
  },
  'bc-typed': () => bcHandle(U.bcTyped),
  'bc-link': () => { const id = U.bcPick, code = U.bc.unknown; if (!id || !code) return; S.barcodes = { ...S.barcodes, [code]: isNaN(Number(id)) ? id : Number(id) }; bcApply(id, code); },
  'bc-count': (d) => { U.bcNewCount = d.v === '1'; render(); },
  'bc-newitem': () => {
    const name = L.titleCase((U.bcNewName || '').trim()), code = U.bc.unknown;
    if (!name || !code) { snackShow('Ürün adını yaz'); return; }
    let it = S.items.find((i) => L.normalize(i.name) === L.normalize(name));
    if (!it) {
      it = U.bcNewCount ? L.newItem({ id: L.nextId(S.items), name, place: 'Buzdolabı', count: true, qty: 0, target: 4 }) : L.newItem({ id: L.nextId(S.items), name, place: 'Buzdolabı', count: false });
      if (!U.bcNewCount) it = { ...it, status: 'out' };
      S.items = [...S.items, it];
    }
    S.barcodes = { ...S.barcodes, [code]: it.id };
    bcApply(it.id, code);
  },
  'bc-skip': () => { U.bc.unknown = null; render(); },
  // fis
  'scan-open': () => { U.scan = { state: 'idle' }; go('scan'); },
  'scan-go': async () => {
    U.scan = { state: 'busy' }; render();
    try { processReceipt(await N.scanReceiptText()); } catch (e) { U.scan = { state: 'fail' }; }
    render();
  },
  'scan-paste': () => { U.scan = { state: 'busy' }; try { processReceipt(U.scanPaste || ''); } catch (e) { U.scan = { state: 'fail' }; } render(); },
  'scan-new': (d) => {
    const name = addItemFromRaw(d.r);
    S.pending = S.pending.filter((p) => L.normalize(p.raw) !== L.normalize(d.r));
    U.scan.rows = L.parseReceipt(U.scan.text, S.items, S.learned); persist(); render(); snackShow(name + ' yeni ürün olarak eklendi');
  },
  'scan-apply': () => {
    const sc = U.scan; const a = L.applyReceipt(S.items, sc.rows);
    S.checked = { ...S.checked, ...a.ids };
    S.bought = { ...S.bought, ...a.bought };
    U.scan = null; persist(); go('shop');
    snackShow(sc.partial ? 'Okunan ürünler işaretlendi. Kalanını elle işaretle.' : 'Fişteki ürünler işaretlendi');
  },
  // eslestirme
  'pend-link': (d) => {
    const p = S.pending[d.k]; const id = U.pendingPick[d.k] != null ? U.pendingPick[d.k] : (S.items.find((i) => i.name === p.sug) || S.items[0] || {}).id;
    const it = itemBy(id); if (!it) return;
    S.learned = [...S.learned, { raw: p.raw, name: it.name }]; S.pending = S.pending.filter((_, k) => String(k) !== String(d.k)); U.pendingPick = {}; persist(); render(); snackShow(p.raw + ' artık ' + it.name + ' sayılır');
  },
  'pend-new': (d) => { const p = S.pending[d.k]; if (!p) return; const name = addItemFromRaw(p.raw); S.pending = S.pending.filter((_, k) => String(k) !== String(d.k)); persist(); render(); snackShow(name + ' yeni ürün olarak eklendi'); },
  'pend-skip': (d) => { const p = S.pending[d.k]; S.pending = S.pending.filter((_, k) => String(k) !== String(d.k)); U.pendingPick = {}; persist(); render(); snackShow(p.raw + ' bir daha sorulmayacak'); },
  // yedek / ayar
  export: async () => { const ok = await N.exportFile('mutfak-stok-yedek.json', L.exportData(S)); if (ok) { S.settings.lastBackupAt = new Date().toISOString(); persist(); render(); snackShow('Yedek dosyası hazır'); } else snackShow('Yedek oluşturulamadı'); },
  'backup-snooze': () => { S.settings.backupSnoozeUntil = Date.now() + 2 * 86400000; persist(); render(); },
  theme: (d) => { S.settings.theme = d.v; persist(); render(); },
  fs: (d) => { S.settings.fontScale = parseFloat(d.v); persist(); render(); },
  restore: async () => {
    try { const txt = await N.pickFileText(); const data = L.importData(txt); S = Object.assign(DEFAULT(), data); S.settings = Object.assign(DEFAULT().settings, data.settings || {}, { onboarded: true }); persist(); go('fridge'); snackShow('Yedek geri yüklendi'); }
    catch (e) { snackShow(e.message || 'Yedek okunamadı'); }
  },
  reset: () => { if (!confirm('Tüm ürünler ve ayarlar silinsin mi?')) return; S = DEFAULT(); persist(); go('onboard'); },
  'ob-seed': () => { S.items = L.seedItems(); finishOnboard(); },
  'ob-empty': () => { finishOnboard(); }
};

function advanceCheck() {
  U.checkQty = null;
  const last = S.checkIdx + 1 >= S.items.length;
  S.checkIdx = last ? 0 : S.checkIdx + 1; S.menu = null; persist();
  go(last ? 'insights' : 'check');
}
function finishOnboard() { S.settings.onboarded = true; persist(); go('fridge'); }

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const fn = ACTIONS[el.dataset.act]; if (!fn) return;
  e.preventDefault(); fn(el.dataset, el);
});
document.addEventListener('input', (e) => {
  const k = e.target.dataset && e.target.dataset.in; if (!k) return;
  const v = e.target.value;
  if (k === 'extraText') U.extraText = v;
  else if (k === 'typed') U.typed = v;
  else if (k === 'scanPaste') U.scanPaste = v;
  else if (k === 'bcTyped') U.bcTyped = v;
  else if (k === 'bcNewName') U.bcNewName = v;
  else if (k === 'bcPick') { U.bcPick = v; render(); }
  else if (k === 'editName') U.edit.name = v;
  else if (k === 'editUnit') U.edit.unit = v;
  else if (k === 'editExp') U.edit.expiry = v;
  else if (k === 'bcExp') U.bcExp = v;
  else if (k === 'pick') U.pendingPick[e.target.dataset.k] = e.target.value;
});
document.addEventListener('change', (e) => { if (e.target.dataset && e.target.dataset.in === 'pick') U.pendingPick[e.target.dataset.k] = e.target.value; });

N.onNotificationTap((open) => {
  U.scan = null;
  if (open === 'check' && S.items.length) { S.checkIdx = 0; U.checkQty = null; go('check'); } else if (open === 'fridge') go('fridge'); else go('buy');
});
N.onBack(() => {
  if (['fridge', 'onboard'].includes(U.tab)) N.exitApp();
  else if (U.tab === 'barcode') ACTIONS['bc-close']();
  else if (U.tab === 'notif' || U.tab === 'match' || U.tab === 'insights') go('settings');
  else go('fridge');
});

window.__app = { get S() { return S; }, get U() { return U; }, go, render, ACTIONS };
render();
persist();
