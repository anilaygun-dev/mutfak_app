// Telefon ozellikleri. Tarayicida (test) calisan yedekleri vardir.
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { SpeechRecognition } from '@capacitor-community/speech-recognition';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { TextRecognition } from '@capacitor-mlkit/text-recognition';
import { BarcodeScanner } from '@capacitor-mlkit/barcode-scanning';
import { Share } from '@capacitor/share';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { App } from '@capacitor/app';
import { capWeekday } from './logic.js';

export const isNative = () => Capacitor.isNativePlatform();
const KEY = 'mutfak-stok-v1';

export function loadState() {
  try { const t = localStorage.getItem(KEY); return t ? JSON.parse(t) : null; } catch (e) { return null; }
}
export function saveState(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* dolu olabilir */ }
}

// ---------- bildirim ----------
export async function scheduleWeekly({ id = 1, on, day, min, title, body, open = 'buy' }) {
  if (!isNative()) { window.__sched = window.__sched || {}; window.__sched[id] = on ? { day, min, title, body, open } : null; return { ok: true, web: true }; }
  try {
    let p = await LocalNotifications.checkPermissions();
    if (p.display !== 'granted' && on) p = await LocalNotifications.requestPermissions();
    await LocalNotifications.cancel({ notifications: [{ id }] });
    if (!on) return { ok: true };
    if (p.display !== 'granted') return { ok: false, reason: 'izin' };
    await LocalNotifications.schedule({
      notifications: [{
        id, title, body,
        schedule: { on: { weekday: capWeekday(day), hour: Math.floor(min / 60), minute: min % 60 }, allowWhileIdle: true },
        extra: { open }
      }]
    });
    return { ok: true };
  } catch (e) { return { ok: false, reason: String(e && e.message || e) }; }
}

export async function testNotification(body) {
  if (!isNative()) { window.__testNotif = body; return { ok: true }; }
  try {
    let p = await LocalNotifications.requestPermissions();
    if (p.display !== 'granted') return { ok: false, reason: 'izin' };
    await LocalNotifications.schedule({ notifications: [{ id: 2, title: 'Mutfak Stok', body, schedule: { at: new Date(Date.now() + 5000) }, extra: { open: 'buy' } }] });
    return { ok: true };
  } catch (e) { return { ok: false, reason: String(e && e.message || e) }; }
}

export function onNotificationTap(cb) {
  if (!isNative()) return;
  LocalNotifications.addListener('localNotificationActionPerformed', (ev) => cb(ev && ev.notification && ev.notification.extra && ev.notification.extra.open));
}

export function onBack(cb) {
  if (!isNative()) return;
  App.addListener('backButton', () => cb());
}
export function exitApp() { if (isNative()) App.exitApp(); }

// ---------- ses ----------
// hata kodlari: 'mic' (izin yok), 'net' (internet yok), 'yok' (cihazda yok)
export async function listen(onPartial) {
  if (!isNative()) {
    if (window.__fakeSpeech) {
      const f = window.__fakeSpeech;
      if (f.error) throw Object.assign(new Error(f.error), { code: f.error });
      onPartial && onPartial(f.text);
      return { stop: async () => f.text };
    }
    const W = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!W) throw Object.assign(new Error('yok'), { code: 'yok' });
    const r = new W(); r.lang = 'tr-TR'; r.interimResults = true; let text = '';
    r.onresult = (e) => { text = Array.from(e.results).map((x) => x[0].transcript).join(' '); onPartial && onPartial(text); };
    r.start();
    return { stop: async () => { try { r.stop(); } catch (e) { /* */ } return text; } };
  }
  const av = await SpeechRecognition.available();
  if (!av.available) throw Object.assign(new Error('yok'), { code: 'yok' });
  const perm = await SpeechRecognition.requestPermissions();
  if (perm.speechRecognition !== 'granted') throw Object.assign(new Error('mic'), { code: 'mic' });
  let text = '';
  const h = await SpeechRecognition.addListener('partialResults', (d) => { if (d.matches && d.matches[0]) { text = d.matches[0]; onPartial && onPartial(text); } });
  try {
    SpeechRecognition.start({ language: 'tr-TR', maxResults: 1, partialResults: true, popup: false }).then((r) => {
      if (r && r.matches && r.matches[0]) { text = r.matches[0]; onPartial && onPartial(text); }
    }).catch(() => {});
  } catch (e) {
    const msg = String(e && e.message || e).toLowerCase();
    throw Object.assign(new Error(msg), { code: /network|internet|connect/.test(msg) ? 'net' : 'yok' });
  }
  return { stop: async () => { try { await SpeechRecognition.stop(); } catch (e) { /* */ } try { h.remove(); } catch (e) { /* */ } return text; } };
}

// ---------- fis ----------
// Fotografi ceker, telefonda okur, dosyayi hemen siler. Metin dondurur.
export async function scanReceiptText() {
  if (!isNative()) {
    if (window.__fakeReceipt != null) { window.__receiptDeleted = true; return window.__fakeReceipt; }
    throw Object.assign(new Error('yok'), { code: 'yok' });
  }
  const photo = await Camera.getPhoto({ resultType: CameraResultType.Uri, source: CameraSource.Camera, quality: 85, saveToGallery: false, correctOrientation: true });
  const path = photo.path || photo.webPath;
  let text = '';
  try {
    const r = await TextRecognition.processImage({ path });
    text = (r && r.text) || '';
  } finally {
    try { await Filesystem.deleteFile({ path: path.startsWith('file://') ? path : 'file://' + path }); } catch (e) { /* onbellek zaten temizlenir */ }
  }
  return text;
}

// ---------- paylasma / yedek ----------
export async function shareText(title, text) {
  if (isNative()) { try { await Share.share({ title, text, dialogTitle: title }); return true; } catch (e) { return false; } }
  window.__shared = { title, text };
  if (navigator.share) { try { await navigator.share({ title, text }); return true; } catch (e) { return false; } }
  try { await navigator.clipboard.writeText(text); } catch (e) { /* */ }
  return true;
}

export async function exportFile(name, json) {
  if (isNative()) {
    try {
      const r = await Filesystem.writeFile({ path: name, data: json, directory: Directory.Cache, encoding: 'utf8' });
      await Share.share({ title: 'Mutfak Stok yedeği', url: r.uri, dialogTitle: 'Yedeği kaydet' });
      return true;
    } catch (e) { return false; }
  }
  window.__exported = { name, json };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
  return true;
}

export function pickFileText(accept) {
  return new Promise((resolve, reject) => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = accept || '.json,application/json';
    i.onchange = () => { const f = i.files && i.files[0]; if (!f) return reject(new Error('Dosya seçilmedi')); const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = () => reject(new Error('Dosya okunamadı')); r.readAsText(f); };
    i.click();
  });
}

// Barkod okutur. Okunan metni doner; iptalde '' doner. Hata kodlari: modul, yok.
export async function scanBarcode() {
  if (!isNative()) {
    if (window.__fakeBarcode != null) { const f = window.__fakeBarcode; return Array.isArray(f) ? (f.shift() || '') : f; }
    throw Object.assign(new Error('yok'), { code: 'yok' });
  }
  try {
    const sup = await BarcodeScanner.isSupported();
    if (!sup.supported) throw Object.assign(new Error('yok'), { code: 'yok' });
    const av = await BarcodeScanner.isGoogleBarcodeScannerModuleAvailable();
    if (!av.available) { try { await BarcodeScanner.installGoogleBarcodeScannerModule(); } catch (e) { /* yoksay */ } throw Object.assign(new Error('modul'), { code: 'modul' }); }
    const r = await BarcodeScanner.scan();
    const b = r && r.barcodes && r.barcodes[0];
    return b ? (b.rawValue || b.displayValue || '') : '';
  } catch (e) {
    if (e && (e.code === 'modul' || e.code === 'yok')) throw e;
    return ''; // kullanici vazgecti
  }
}

// Son kullanma uyarilari: tek seferlik bildirimler (kimlik >= 1000). Eskileri silip yenilerini kurar.
export async function scheduleExpiries(list) {
  if (!isNative()) { window.__expSched = list; return { ok: true, web: true }; }
  try {
    const pend = await LocalNotifications.getPending();
    const old = (pend.notifications || []).filter((n) => n.id >= 1000).map((n) => ({ id: n.id }));
    if (old.length) await LocalNotifications.cancel({ notifications: old });
    if (!list.length) return { ok: true };
    let p = await LocalNotifications.checkPermissions();
    if (p.display !== 'granted') p = await LocalNotifications.requestPermissions();
    if (p.display !== 'granted') return { ok: false, reason: 'izin' };
    await LocalNotifications.schedule({
      notifications: list.map((a) => ({ id: a.id, title: a.title, body: a.body, schedule: { at: new Date(a.at), allowWhileIdle: true }, extra: { open: 'fridge' } }))
    });
    return { ok: true };
  } catch (e) { return { ok: false, reason: String(e && e.message || e) }; }
}
