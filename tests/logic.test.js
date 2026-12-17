import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/logic.js';

const items = () => L.seedItems();

test('normalize: Türkçe karakter ve büyük harf', () => {
  assert.equal(L.normalize('TAVUK GÖĞSÜ'), 'tavuk gogsu');
  assert.equal(L.normalize('Işık Çay'), 'isik cay');
  assert.equal(L.normalize('İNDİRİM -4,50'), 'indirim 4 50');
});

test('durum: sayılabilir ürün qty ve minimuma göre', () => {
  const y = items().find((i) => i.name === 'Yumurta');
  assert.equal(L.statusOf(y), 'low'); // 3 < 5
  assert.equal(L.statusOf({ ...y, qty: 5 }), 'var');
  assert.equal(L.statusOf({ ...y, qty: 0 }), 'out');
  const d = items().find((i) => i.name === 'Domates');
  assert.equal(L.statusOf(d), 'out');
});

test('alınacaklar: eksikler, miktar ve tek seferlik', () => {
  const l = L.buyList(items(), [{ id: 'x1', name: 'Pil' }]);
  const names = l.map((x) => x.name);
  for (const n of ['Yumurta', 'Domates', 'Tavuk göğsü', 'Makarna', 'Ekmek', 'Pil']) assert.ok(names.includes(n), n);
  assert.ok(!names.includes('Süt'));
  assert.equal(l.find((x) => x.name === 'Yumurta').need, 7); // 10-3
  assert.equal(l.find((x) => x.name === 'Pil').reason, 'Tek seferlik');
});

test('bildirim metni', () => {
  assert.match(L.notifBody(items(), []), /^Son kontrolünde 5 ürün eksikti: Yumurta/);
  const full = items().map((i) => ({ ...i, status: 'var', qty: i.count ? i.target : 0 }));
  assert.equal(L.notifBody(full, []), 'Alışveriş günü. Alınacaklar listene bak.');
});

test('bildirim günü: Capacitor weekday dönüşümü', () => {
  assert.equal(L.capWeekday(0), 2); // Pazartesi
  assert.equal(L.capWeekday(5), 7); // Cumartesi
  assert.equal(L.capWeekday(6), 1); // Pazar
  assert.equal(L.fmtTime(600), '10:00');
  assert.equal(L.fmtTime(1439), '23:59');
});

test('eşleştirme: fiş yazımları', () => {
  const it = items();
  const m = (raw) => (L.matchProduct(raw, it) || {}).name;
  assert.equal(m('DOMATES KG'), 'Domates');
  assert.equal(m('TAV GOGUS 1KG'), 'Tavuk göğsü');
  assert.equal(m('YUMURTA 15LI'), 'Yumurta');
  assert.equal(m('MAKARNA 500G'), 'Makarna');
  assert.equal(m('PINAR SUT 1L'), 'Süt');
  assert.equal(m('SUZME YOGURT 1KG'), 'Yoğurt');
  assert.equal(m('PIRINC BALDO 1KG'), 'Pirinç');
  assert.equal(m('SIZMA ZEYTINYAGI 1LT'), 'Zeytinyağı');
  assert.equal(m('SIMIT'), 'Ekmek');
  assert.equal(m('KIRMIZI BIBER'), undefined);
  assert.equal(m('ZEYTIN SIYAH 400G'), 'Zeytin');
});

test('eşleştirme: zeytin ile zeytinyağı karışmaz', () => {
  const it = items();
  assert.equal(L.matchProduct('ZEYTINYAGI 2L', it).name, 'Zeytinyağı');
  assert.equal(L.matchProduct('YESIL ZEYTIN', it).name, 'Zeytin');
});

test('eşleştirme: öğrenilen ad öncelikli', () => {
  const it = items();
  assert.equal(L.matchProduct('KASAR DILIMLI', it), null);
  const learned = [{ raw: 'KASAR DILIMLI', name: 'Beyaz peynir' }];
  assert.equal(L.matchProduct('kasar dilimli', it, learned).name, 'Beyaz peynir');
});

test('fiş: ürün olmayan satırlar', () => {
  assert.match(L.notProductReason('INDIRIM -4,50'), /İndirim/);
  assert.match(L.notProductReason('IADE SUT 1L'), /İade/);
  assert.match(L.notProductReason('TOPLAM 312,40'), /Toplam/);
  assert.match(L.notProductReason('KDV %1'), /Vergi/);
  assert.match(L.notProductReason('BULASIK DETERJANI'), /Mutfak dışı/);
  assert.equal(L.notProductReason('DOMATES KG'), null);
});

test('fiş: tam ayrıştırma', () => {
  const text = [
    'MIGROS', 'FIS NO 0042', 'DOMATES KG   *29,90', 'TAV GOGUS 1KG  189,50', 'YUMURTA 15LI 74,90',
    'MAKARNA 500G 18,25', 'INDIRIM -4,50', 'IADE SUT 1L 32,00', 'BULASIK DETERJANI 89,90', 'SIMIT 12,00', 'KDV %1 3,10', 'TOPLAM 312,40'
  ].join('\n');
  const rows = L.parseReceipt(text, items());
  const kinds = rows.map((r) => r.kind + ':' + (r.name || r.raw));
  assert.deepEqual(rows.filter((r) => r.kind === 'match').map((r) => r.name), ['Domates', 'Tavuk göğsü', 'Yumurta', 'Makarna', 'Ekmek']);
  assert.equal(rows.find((r) => r.name === 'Yumurta').qty, 15);
  assert.ok(rows.some((r) => r.kind === 'skip' && /İade/.test(r.reason)), kinds.join('|'));
  assert.ok(rows.some((r) => r.kind === 'skip' && /İndirim/.test(r.reason)));
  assert.ok(rows.some((r) => r.kind === 'skip' && /Toplam/.test(r.reason)));
  assert.ok(!rows.some((r) => /FIS NO/.test(r.raw) && r.kind === 'match'));
});

test('fiş: iade edilen süt alınmış sayılmaz', () => {
  const rows = L.parseReceipt('IADE SUT 1L 32,00', items());
  assert.equal(rows.length, 1);
  assert.equal(rows[0].kind, 'skip');
});

test('ses: cümle çözümü', () => {
  const p = L.parseVoice('yumurta 10 tane minimum 5, süt 3 şişe, domates bitti, tavuk göğsü azalıyor, zeytin var', items());
  const by = (n) => p.find((x) => x.name === n);
  assert.equal(by('Yumurta').qty, 10);
  assert.equal(by('Yumurta').min, 5);
  assert.equal(by('Süt').qty, 3);
  assert.equal(by('Süt').unit, 'şişe');
  assert.equal(by('Domates').status, 'out');
  assert.equal(by('Tavuk göğsü').status, 'low');
  assert.equal(by('Zeytin').status, 'var');
  assert.equal(p.length, 5);
});

test('ses: sayı sözcükleri ve yeni ürün', () => {
  const p = L.parseVoice('üç kap yoğurt ve iki paket bulgur', items());
  assert.equal(p[0].name, 'Yoğurt'); assert.equal(p[0].qty, 3);
  assert.equal(p[1].name, 'Bulgur'); assert.equal(p[1].isNew, true); assert.equal(p[1].qty, 2);
});

test('ses: en az ile minimum', () => {
  const p = L.parseVoice('yumurta en az 6', items());
  assert.equal(p[0].min, 6);
});

test('ses: uygula, yeni ürün ekler ve mevcut ürünü günceller', () => {
  const p = L.parseVoice('yumurta 12 minimum 6, bulgur 2 paket, domates var', items());
  const r = L.applyVoice(items(), p);
  const y = r.items.find((i) => i.name === 'Yumurta');
  assert.equal(y.qty, 12); assert.equal(y.min, 6); assert.equal(y.target, 12);
  const b = r.items.find((i) => i.name === 'Bulgur');
  assert.ok(b && b.count && b.qty === 2 && b.unit === 'paket');
  assert.equal(r.items.find((i) => i.name === 'Domates').status, 'var');
});

test('alışveriş: tam ve kısmi alım', () => {
  const it = items();
  const yum = it.find((i) => i.name === 'Yumurta').id;
  const dom = it.find((i) => i.name === 'Domates').id;
  // tam alim (7 lazim)
  let r = L.commitShopping(it, [], { [yum]: true, [dom]: true }, {});
  assert.equal(r.partial, false);
  assert.equal(r.items.find((i) => i.id === yum).qty, 10);
  assert.equal(L.statusOf(r.items.find((i) => i.id === dom)), 'var');
  // kismi alim: 7 lazimdi 5 aldim
  r = L.commitShopping(it, [], { [yum]: true }, { [yum]: 5 });
  assert.equal(r.partial, true);
  const y = r.items.find((i) => i.id === yum);
  assert.equal(y.qty, 8); assert.equal(y.owed, 2);
  const l = L.buyList(r.items);
  assert.equal(l.find((x) => x.id === yum).need, 2); // eksik kalan listede
  assert.equal(l.find((x) => x.id === yum).reason, 'Eksik kaldı');
});

test('alışveriş: tek seferlik ürün alınınca silinir', () => {
  const r = L.commitShopping(items(), [{ id: 'x1', name: 'Pil' }, { id: 'x2', name: 'Çöp poşeti' }], { x1: true }, {});
  assert.deepEqual(r.extras.map((e) => e.name), ['Çöp poşeti']);
});

test('haftalık kontrol: tüketim farkı ve geçmiş', () => {
  const y = items().find((i) => i.name === 'Yumurta');
  const a = L.applyWeeklyCount({ ...y, qty: 10, weekStart: 10 }, 2);
  assert.equal(a.hist[a.hist.length - 1], 8);
  assert.equal(a.weekStart, 2); assert.equal(a.qty, 2);
  const b = L.applyWeeklyCount(a, 5); // sayim artmis: tuketim 0
  assert.equal(b.hist[b.hist.length - 1], 0);
});

test('tüketimden öğrenme: yumurta önerisi', () => {
  const it = items();
  const r = L.insights(it);
  const y = r.find((x) => x.name === 'Yumurta');
  assert.equal(y.suggest, true);
  assert.equal(y.sug, 8); // ort. 7.7 -> 8
  assert.equal(r.find((x) => x.name === 'Süt').suggest, false);
  assert.equal(L.insights(it, { [y.id]: true }).find((x) => x.name === 'Yumurta').suggest, false);
  const t = L.applyTarget(it.find((i) => i.name === 'Yumurta'), 8);
  assert.equal(t.target, 8);
});

test('menü: elindekilere göre, 7 gün, tekrarsız', () => {
  const m = L.buildMenu(items(), {});
  assert.equal(m.length, 7);
  assert.equal(new Set(m.map((x) => x.title)).size, 7);
  assert.ok(m[0].missing.length <= m[6].missing.length);
  const miss = L.menuMissing(m);
  assert.ok(Array.isArray(miss));
  assert.match(L.menuShareText(m), /Bu haftanın menüsü/);
});

test('menü: stokta hepsi varsa ilk yemekler hazır', () => {
  const full = items().map((i) => ({ ...i, status: 'var', qty: i.count ? i.target : 0 }));
  const m = L.buildMenu(full, {});
  assert.ok(m.every((x) => x.ready));
});

test('yedek: dışa/içe aktarma', () => {
  const st = { items: items(), extras: [], learned: [], settings: { notifDay: 5 } };
  const txt = L.exportData(st);
  const back = L.importData(txt);
  assert.equal(back.items.length, 14);
  assert.throws(() => L.importData('{"a":1}'), /yedeği değil/);
});

test('fiş: mağaza adı ve adres satırları ürün sayılmaz', () => {
  const rows = L.parseReceipt('MIGROS\nATATURK CAD NO 5 ISTANBUL\nDOMATES KG 29,90\nSUT 1L 30,00\nTOPLAM 59,90', items());
  assert.deepEqual(rows.filter((r) => r.kind === 'miss'), []);
  assert.deepEqual(rows.filter((r) => r.kind === 'match').map((r) => r.name), ['Domates', 'Süt']);
});

test('yemek listesi: en az 100 yemek, tekrarsız, malzemeli', () => {
  assert.ok(L.RECIPES.length >= 100, String(L.RECIPES.length));
  assert.equal(new Set(L.RECIPES.map((r) => r.title)).size, L.RECIPES.length);
  assert.ok(L.RECIPES.every((r) => r.ing.length >= 1 && r.title.length > 2));
});

test('menü: tarif malzemesi ürün adının parçasıysa eşleşir (Kıyma -> Dana kıyma)', () => {
  const it = [...items(), L.newItem({ id: 99, name: 'Dana kıyma', count: false })];
  assert.equal(L.ingStatus('Kıyma', it).ok, true);
  assert.equal(L.ingStatus('Kıyma', items()).ok, false);
  // fis eslestirmede ters eslesme kapali: ZEYTIN, Zeytinyağı'na gitmez
  const only = items().filter((i) => i.name !== 'Zeytin');
  assert.equal(L.matchProduct('ZEYTIN', only), null);
});

test('menü: kendi eklediğin ürünle çalışan yemekler öne çıkar', () => {
  const it = items().map((i) => ({ ...i, status: 'out', qty: 0 }));
  it.push(L.newItem({ id: 50, name: 'Bulgur', count: false }), L.newItem({ id: 51, name: 'Domates', count: false }));
  const m = L.buildMenu(it.filter((i) => i.id >= 50), {});
  assert.ok(m[0].missing.length <= 1);
});

test('kilogram bazlı takip: yarım adım, ondalık gösterim, eksik miktar', () => {
  const k = L.newItem({ id: 70, name: 'Domates', count: true, unit: 'kg', qty: 2, target: 3, min: 1 });
  assert.equal(L.stepOf(k), 0.5);
  assert.equal(L.stepOf({ unit: 'adet' }), 1);
  assert.equal(L.fmtQty(2.5), '2,5'); assert.equal(L.fmtQty(2), '2'); assert.equal(L.fmtQty(1.25), '1,25');
  const l = L.buyList([{ ...k, qty: 0.5 }]);
  assert.equal(l[0].need, 2.5); assert.equal(l[0].reason, 'Azalıyor');
  assert.equal(L.statusOf({ ...k, qty: 0.5 }), 'low');
  assert.equal(L.statusOf({ ...k, qty: 1 }), 'var');
});

test('kilogram: fişteki ağırlık miktara çevrilir, alım stoğa eklenir', () => {
  const k = L.newItem({ id: 70, name: 'Domates', count: true, unit: 'kg', qty: 0, target: 3, min: 1 });
  assert.equal(L.qtyFromRaw('DOMATES 1,250 KG', k), 1.25);
  assert.equal(L.qtyFromRaw('DOMATES KG', k), 1);
  const r = L.commitShopping([k], [], { 70: true }, { 70: 1.25 });
  assert.equal(r.items[0].qty, 1.25); assert.equal(r.items[0].owed, 1.75); assert.equal(r.partial, true);
});

test('kilogram: sesle 2 kilo', () => {
  const k = L.newItem({ id: 70, name: 'Domates', count: true, unit: 'kg', qty: 0, target: 3, min: 1 });
  const p = L.parseVoice('domates 2 kilo', [k]);
  assert.equal(p[0].qty, 2); assert.equal(p[0].unit, 'kg');
});

test('yedek zamanı: haftada bir', () => {
  const now = Date.parse('2026-12-17T10:00:00Z');
  assert.equal(L.backupDue(null, now), true);
  assert.equal(L.backupDue('2026-12-16T10:00:00Z', now), false);
  assert.equal(L.backupDue('2026-12-10T09:00:00Z', now), true);
  assert.equal(L.backupDue('bozuk', now), true);
});

test('menü: hariç tutulan yemek bir daha çıkmaz', () => {
  const m1 = L.buildMenu(items(), {});
  const ex = [m1[0].title, m1[1].title];
  const m2 = L.buildMenu(items(), { exclude: ex });
  assert.ok(m2.every((x) => !ex.includes(x.title)));
  assert.equal(m2.length, 7);
});

test('bildirim metinleri', () => {
  assert.match(L.CHECK_NOTIF_BODY, /haftalık kontrol/);
});

test('barkod: normalize', () => {
  assert.equal(L.normBarcode(' 8690504 000012 '), '8690504000012');
  assert.equal(L.normBarcode('12'), '');
  assert.equal(L.normBarcode(null), '');
});

test('barkod: sayılan ürün ekle/çıkar, kg yarım adım, sıfırın altına inmez', () => {
  const a = L.newItem({ id: 1, name: 'Süt', count: true, qty: 1, target: 3 });
  const k = L.newItem({ id: 2, name: 'Domates', count: true, unit: 'kg', qty: 1, target: 3 });
  const base = [a, k];
  let r = L.applyBarcode(base, 1, 'add');
  assert.equal(r.items[0].qty, 2); assert.equal(r.label, 'Süt +1'); assert.equal(r.items[0].weekStart, 2);
  r = L.applyBarcode(base, 2, 'add'); assert.equal(r.items[1].qty, 1.5); assert.equal(r.label, 'Domates +0,5');
  r = L.applyBarcode(base, 1, 'remove'); assert.equal(r.items[0].qty, 0);
  const z = L.applyBarcode(r.items, 1, 'remove'); assert.equal(z.changed, false); assert.equal(z.items, r.items);
  assert.equal(base[0].qty, 1, 'özgün dizi değişmedi');
});

test('barkod: sayılamayan ürün Var → Azalıyor → Bitti, ekleyince Var', () => {
  const p = L.newItem({ id: 5, name: 'Peynir', count: false });
  let r = L.applyBarcode([p], 5, 'remove'); assert.equal(r.items[0].status, 'low');
  r = L.applyBarcode(r.items, 5, 'remove'); assert.equal(r.items[0].status, 'out');
  assert.equal(L.applyBarcode(r.items, 5, 'remove').changed, false);
  r = L.applyBarcode(r.items, 5, 'add'); assert.equal(r.items[0].status, 'var');
  assert.equal(L.applyBarcode(r.items, 5, 'add').changed, false);
  assert.equal(L.applyBarcode([p], 99, 'add').changed, false);
});
