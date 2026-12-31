import { _electron } from 'playwright-core';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path';
const exe = process.argv[2]; const T = process.env.TEMP; const H = path.join(T, 'ci-helpers'); fs.mkdirSync(H, { recursive: true }); { const h0 = path.join(path.dirname(exe), 'resources', 'helpers'); for (const f of fs.readdirSync(h0)) if (/\.dll$|^ff/.test(f)) fs.writeFileSync(path.join(H, f), fs.readFileSync(path.join(h0, f))); } // a csomag programjait kívülről nem lehet indítani, a teszt saját másolatot használ
const ok = (n, v, x = '') => console.log(v ? 'PASS' : 'FAIL', n, x);
const udir = path.join(T, 'Ékezetes őű teszt'); fs.mkdirSync(udir, { recursive: true });
fs.copyFileSync(path.join(process.env.APPDATA, 'Scoop Chat', 'license.json'), path.join(udir, 'license.json'));
const env = { ...process.env, HENI_CHAT_TEST: '1', SCOOP_USER_DATA: udir };
const app = await _electron.launch({ executablePath: exe, env });
const w = await app.firstWindow(); w.on('pageerror', (e) => console.log('[pageerror]', e.message));
w.on('dialog', (d) => d.dismiss().catch(() => {}));
for (let i = 0; i < 60; i++) { if (await w.evaluate(() => !!(typeof S !== 'undefined' && S)).catch(() => false)) break; await w.waitForTimeout(2000); }
ok('belépés ékezetes mappával', await w.evaluate(() => !!(S && S.userId)));
ok('Store-példány (csomagazonosság)', await app.evaluate(() => process.windowsStore === true), await app.evaluate(() => process.execPath));
await w.waitForTimeout(3000);
try {
  const id = await w.evaluate(() => botRoom('signal'));
  await w.evaluate(async (id) => { openRoom(id); await sendContent(rooms.get(id), 'm.room.message', { msgtype: 'm.text', body: 'login' }); }, id);
  let got = false;
  for (let i = 0; i < 30 && !got; i++) { await w.waitForTimeout(1000); got = await w.evaluate((id) => !!rooms.get(id)?.timeline.find((x) => x.sender.startsWith('@signalbot:') && x.content?.msgtype === 'm.image'), id); }
  ok('Signal QR', got);
} catch (e) { ok('Signal QR', false, e.message); }
const step = async (n, f) => { const t = Date.now(); try { const r = await f(); ok(n, r.ok, `${((Date.now() - t) / 1000).toFixed(1)}s ${r.x ?? ''}`); } catch (e) { ok(n, false, e.message.slice(0, 400)); } };
// hidak botjai (a botszoba megvan-e)
for (const k of ['whatsapp', 'messenger', 'gmessages', 'telegram', 'instagram']) await step('híd: ' + k, async () => { const r = await w.evaluate((k) => botRoom(k), k); return { ok: !!r }; });
// ---- 1.1.45: hívások, megosztott videó, jegyzet, visszavonás, elrendezés ----
const shots = path.join(process.cwd(), 'shots'); fs.mkdirSync(shots, { recursive: true });
await app.evaluate(({ shell }) => { global.opened = []; shell.openExternal = async (u) => { global.opened.push(u); }; });
const { DatabaseSync } = await import('node:sqlite');
const ins = (db, table, vals) => {
  const d = new DatabaseSync(path.join(udir, 'runtime', db, db + '.db'), { enableForeignKeyConstraints: false });
  try {
    d.exec('PRAGMA busy_timeout=8000'); const row = {};
    for (const c of d.prepare(`pragma table_info(${table})`).all()) if (c.name in vals) row[c.name] = vals[c.name]; else if (c.notnull && c.dflt_value == null) row[c.name] = /INT|BOOL/i.test(c.type) ? 0 : /JSON/i.test(c.type) ? '{}' : '';
    const k = Object.keys(row); d.prepare(`insert into ${table} (${k.map((x) => `"${x}"`).join(',')}) values (${k.map(() => '?').join(',')})`).run(...k.map((x) => row[x]));
  } finally { d.close(); }
};
const U = '11111111-2222-3333-4444-555555555555';
const cases = [
  ['whatsapp', 'whatsapp', { other_user_id: '15550100001' }, /web\.whatsapp\.com\/send\?phone=15550100001$/],
  ['messenger', 'meta', { id: '1000001', other_user_id: '1000001', metadata: '{"thread_type":15}' }, /groupcall\/ROOM:\/\?.*peer_id=1000001/],
  ['signal', 'signal', { other_user_id: U }, /^sgnl:\/\/signal\.me\/#p\/\+15550100002$/, () => ins('signal', 'signalmeow_recipients', { aci_uuid: U, e164_number: '+15550100002' })],
  ['telegram', 'telegram', { other_user_id: '1000002' }, /^tg:\/\/user\?id=1000002$/],
  ['gmessages', 'gmessages', { other_user_id: 'x.1' }, /^tel:\+15550100003$/, () => ins('gmessages', 'ghost', { id: 'x.1', metadata: '{"phone":"+15550100003"}' })],
];
for (const [net, db, v, re, extra] of cases) await step('hívás-cél: ' + net, async () => { const mx = `!ci${net}:scoop.local`; ins(db, 'portal', { id: 'ci1', mxid: mx, ...v }); extra?.(); const r = await w.evaluate((o) => window.native.callStart(o), { net, roomId: mx, dry: true }); return { ok: re.test(r.web || r.ext || ''), x: JSON.stringify(r) }; });
await step('hívás: hiányzó app érthető hibát ad', async () => { const r = await w.evaluate((o) => window.native.callStart(o), { net: 'telegram', roomId: '!citelegram:scoop.local' }); return { ok: r.error === 'noapp' && r.app === 'Telegram', x: JSON.stringify(r) }; });
await step('hívás: telefon (tel:)', async () => { const r = await w.evaluate((o) => window.native.callStart(o), { net: 'gmessages', roomId: '!cigmessages:scoop.local' }); return { ok: r.app === 'Phone Link', x: JSON.stringify(r) }; });
await step('hívás: Messenger a böngészőben', async () => { const r = await w.evaluate((o) => window.native.callStart(o), { net: 'messenger', roomId: '!cimessenger:scoop.local' }); const o = await app.evaluate(() => global.opened.splice(0)); return { ok: r.browser && o.length === 1 && o[0].includes('/groupcall/'), x: JSON.stringify(r) }; });
await step('hívás: WhatsApp-ablak', async () => { const r = await w.evaluate((o) => window.native.callStart(o), { net: 'whatsapp', roomId: '!ciwhatsapp:scoop.local', name: 'CI' }); let t = ''; for (let i = 0; i < 25 && !/WhatsApp/i.test(t); i++) { await w.waitForTimeout(1000); const p = app.windows().find((x) => /whatsapp/.test(x.url())); t = p ? await p.evaluate(() => document.body.innerText.slice(0, 200)).catch(() => '') : ''; } const p = app.windows().find((x) => /whatsapp/.test(x.url())); await p?.screenshot({ path: path.join(shots, 'whatsapp.png') }).catch(() => {}); await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((b) => /whatsapp/.test(b.webContents.getURL())).forEach((b) => b.destroy())); return { ok: r.web && /WhatsApp/i.test(t) && !/update|unsupported|not supported/i.test(t), x: t.replace(/\s+/g, ' ') }; });
for (const u of ['https://www.facebook.com/watch/?v=10153231379946729', 'https://www.facebook.com/facebook/videos/10153231379946729/']) await step('megosztott videó', async () => { const r = await w.evaluate((x) => window.native.playShared(x), u); await w.waitForTimeout(4000); const s = await app.evaluate(async ({ BrowserWindow }) => { const b = BrowserWindow.getAllWindows().find((x) => /plugins\/video/.test(x.webContents.getURL())); if (!b) return null; const s = await b.webContents.executeJavaScript("(()=>{const v=document.querySelector('video');return v&&{t:v.currentTime,paused:v.paused,w:v.videoWidth}})()"); b.destroy(); return s; }); return { ok: r.ok && s?.t > 0, x: JSON.stringify([r, s]) }; });
await step('megosztott videó a listában és a buborékban', async () => { const r = await w.evaluate(async () => { const r = rooms.get(await botRoom('signal')); const ev = { event_id: '$ci', type: 'm.room.message', sender: '@signalbot:scoop.local', origin_server_ts: Date.now(), unsigned: {}, content: { msgtype: 'm.image', body: 'x', url: 'mxc://x/y', info: { w: 300, h: 500 }, external_url: 'https://www.facebook.com/reel/123' } }; const d = document.createElement('div'); d.innerHTML = bodyHtml(r, ev); return [previewText(r, ev), d.querySelector('[data-play]')?.dataset.play]; }); return { ok: /🎬/.test(r[0]) && /reel\/123/.test(r[1] || ''), x: JSON.stringify(r) }; });
// saját, üres szoba (nem botszoba): a visszavonás csak beszélgetésben él
const mine = await w.evaluate(async () => { const x = await api('POST', '/createRoom', { name: 'ci szoba', preset: 'private_chat' }); return x.room_id; });
for (let i = 0; i < 20 && !(await w.evaluate((id) => !!rooms.get(id), mine)); i++) await w.waitForTimeout(1000);
await w.evaluate(() => { window.__k = []; $('#input').addEventListener('keydown', (e) => window.__k.push(e.key), true); });
const hasMsg = (b) => w.evaluate((b) => rooms.get(currentRoomId).timeline.filter((e) => e.content?.body === b).length, b);
await step('küldés visszavonása (Ctrl+Z)', async () => { await w.evaluate((id) => openRoom(id), mine); await w.waitForTimeout(2500); await w.fill('#input', 'ci visszavonás'); await w.press('#input', 'Enter'); await w.waitForTimeout(800); const a = await w.evaluate(() => [HOLDS.size, $('#input').value, currentRoomId === [...HOLDS.values()][0]?.roomId]); await w.press('#input', 'Control+z'); await w.waitForTimeout(6500); const b = await w.evaluate(() => [HOLDS.size, $('#input').value, window.__k.join()]); await w.screenshot({ path: path.join(shots, 'visszavonas.png') }); const n = await hasMsg('ci visszavonás'); await w.fill('#input', ''); return { ok: a[0] === 1 && b[0] === 0 && b[1] === 'ci visszavonás' && !n, x: JSON.stringify([a, b, n]) }; });
await step('küldés 5 mp várakozással elmegy', async () => { await w.fill('#input', 'ci elmegy'); await w.press('#input', 'Enter'); await w.waitForTimeout(9000); const s = await w.evaluate(() => [HOLDS.size, rooms.get(currentRoomId).timeline.filter((e) => e.content?.body === 'ci elmegy').map((e) => e.event_id[0] + (e.unsigned?.status || ''))]); return { ok: s[0] === 0 && s[1].length === 1 && s[1][0].startsWith('$'), x: JSON.stringify(s) }; });
await step('botszobában Enterrel azonnal küld', async () => { await w.evaluate(async () => openRoom(await botRoom('signal'))); await w.waitForTimeout(2500); await w.evaluate(() => { window.__k = []; }); await w.fill('#input', 'help'); await w.press('#input', 'Enter'); await w.waitForTimeout(4000); const s = await w.evaluate(() => [$('#input').value, window.__k.join(), document.activeElement?.id]); const n = await hasMsg('help'); return { ok: s[0] === '' && n >= 1, x: JSON.stringify([s, n]) }; });
await step('jegyzet', async () => { await w.click('#act-note'); await w.waitForTimeout(500); await w.fill('.note-t', 'ci jegyzet'); await w.press('.note-t', 'Control+Enter'); await w.waitForTimeout(1500); const t = await w.evaluate(() => JSON.stringify(xd('hu.heni.notes'))); return { ok: /ci jegyzet/.test(t), x: t.slice(0, 120) }; });
for (const [W, HH] of [[1280, 800], [900, 700]]) await step('fejléc minden gombja látszik ' + W, async () => { await app.evaluate(({ BrowserWindow }, [a, b]) => { const x = BrowserWindow.getAllWindows()[0]; x.setSize(a, b); }, [W, HH]); await w.waitForTimeout(800); const r = await w.evaluate(() => { for (const i of ['act-call', 'act-video']) $('#' + i).classList.remove('hidden'); const b = [...document.querySelectorAll('#room-head button')].filter((x) => x.offsetWidth).map((x) => x.getBoundingClientRect()); const o = navigator.windowControlsOverlay?.getTitlebarAreaRect?.(); const t = document.querySelector('#room-head').getBoundingClientRect(); return { right: Math.max(...b.map((x) => x.right)), left: Math.min(...b.map((x) => x.left)), head: t.left, top: t.top, clip: document.querySelector('#room-head .room-actions').getBoundingClientRect().right, iw: innerWidth, overlay: o && o.right, n: b.length }; }); await w.screenshot({ path: path.join(shots, `fo-${W}.png`) }); return { ok: (r.top >= 34 || r.right <= r.iw - 138) && r.right <= r.clip + 1 && r.left >= r.head, x: JSON.stringify(r) }; });
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1280, 800));
await step('GIF-kereső lapoz', async () => { const r = await w.evaluate(async () => { const a = await window.native.gifSearch('cat', 0); const b = await window.native.gifSearch('cat', a.next); return [a.items?.length, b.items?.length, a.error]; }); return { ok: (r[0] > 10 && r[1] > 10) || r[2] === 'nokey', x: JSON.stringify(r) }; });
// videó
const vid = path.join(T, 'próba videó.mp4');
execFileSync(path.join(H, 'ffmpeg.exe'), ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=1080x1920:r=30:d=20', '-f', 'lavfi', '-i', 'sine=d=20', '-c:v', 'libopenh264', '-b:v', '12M', '-c:a', 'aac', vid]);
console.log('videó bájt', fs.statSync(vid).size);
await w.evaluate(() => { const i = document.createElement('input'); i.type = 'file'; i.id = 'ci-file'; document.body.appendChild(i); });
await w.setInputFiles('#ci-file', vid);
await step('videó adatai', async () => { const r = await w.evaluate(async () => { const m = await window.native.videoMeta(document.querySelector('#ci-file').files[0]); return { ...m, thumb: m.thumb?.length }; }); return { ok: r.w === 1080 && r.h === 1920 && r.codec === 'avc1' && r.thumb > 1000, x: JSON.stringify(r) }; });
await step('videó összenyomása', async () => { const r = await w.evaluate(async () => { let n = 0; const m = await window.native.shrinkVideo(document.querySelector('#ci-file').files[0], 8e6, () => n++); return { ...m, n }; }); if (r.path) fs.copyFileSync(r.path, path.join(T, 'kesz.mp4')); return { ok: r.size > 1e5 && r.size <= 8e6, x: JSON.stringify(r) + ' ' + (r.path ? execFileSync(path.join(H, 'ffprobe.exe'), ['-v', 'error', '-show_entries', 'stream=codec_name,width,height,profile', '-of', 'csv=p=0', r.path]).toString().replace(/\s+/g, ' ') : '') }; });
for (const enc of ['h264_mf', 'libopenh264']) await step('kódoló ' + enc, async () => { execFileSync(path.join(H, 'ffmpeg.exe'), ['-v', 'error', '-y', '-i', vid, '-t', '2', '-vf', 'scale=720:1280,format=nv12', '-c:v', enc, '-b:v', '2M', path.join(T, 'e.mp4')], { stdio: 'pipe' }); return { ok: true }; });
// a lejátszás maga az app Chromiumában
await w.setInputFiles('#ci-file', path.join(T, 'kesz.mp4')).catch(() => {});
await step('összenyomott videó lejátszható', async () => { const r = await w.evaluate(() => new Promise((res) => { const v = document.createElement('video'); v.muted = true; v.onloadeddata = () => res({ w: v.videoWidth, d: v.duration }); v.onerror = () => res({ err: v.error?.message }); const f = new FileReader(); v.src = URL.createObjectURL(document.querySelector('#ci-file').files[0]); setTimeout(() => res({ err: 'időtúllépés' }), 15000); })); return { ok: r.w > 0, x: JSON.stringify(r) }; });
await step('küldött videó teljes képernyőn', async () => { const b64 = fs.readFileSync(vid).toString('base64'); await w.evaluate(async ([id, b]) => { openRoom(id); const u = Uint8Array.from(atob(b), (c) => c.charCodeAt(0)); await uploadAndSend(new File([u], 'fs.mp4', { type: 'video/mp4' }), rooms.get(id)); }, [mine, b64]); await w.waitForTimeout(15000); const v = w.locator('#events video').last(); await v.scrollIntoViewIfNeeded(); await v.evaluate((x) => { x.muted = true; return x.play(); }); await v.click({ position: { x: 20, y: 20 } }); await v.evaluate((x) => x.requestFullscreen()); await w.waitForTimeout(2500); const st = () => w.evaluate(() => { const b = document.fullscreenElement?.getBoundingClientRect(); return [document.fullscreenElement?.tagName, b?.width === innerWidth && b?.height === innerHeight]; }); const a = await st(); await w.evaluate((id) => sendContent(rooms.get(id), 'm.room.message', { msgtype: 'm.text', body: 'fs közben' }), mine); await w.waitForTimeout(2000); const b = await st(); await w.evaluate(() => document.exitFullscreen()); await w.waitForTimeout(2000); const n = await hasMsg('fs közben'); return { ok: a[0] === 'VIDEO' && a[1] && b[0] === 'VIDEO' && n === 1, x: JSON.stringify([a, b, n]) }; });
// Google Messages biztonsági ellenőrzés: belépés nélkül a várt hibát adja (azaz az ablak és a script lefut)
await step('Google biztonsági ellenőrzés fut', async () => { const r = await w.evaluate(() => window.native.googleCheck()); const v = JSON.parse(r.botguard_token); return { ok: !!v.token || /missing email/.test(v.error || ''), x: v.error || 'token' }; });
// helyi MI
await step('modellek támogatva', async () => { const r = await w.evaluate(() => window.native.modelsList()); return { ok: r.supported === true }; });
const wav = fs.readFileSync(path.join(T, 'beszed.wav')).toString('base64');
for (const id of ['whisper-base', 'parakeet-ultra']) {
  await step('letöltés ' + id, async () => { await w.evaluate((id) => window.native.modelDownload(id), id); const r = await w.evaluate(() => window.native.modelsList()); return { ok: r.models.find((m) => m.id === id).installed }; });
  await step('átírás ' + id, async () => { const r = await w.evaluate(([b, id]) => window.native.stt(Uint8Array.from(atob(b), (c) => c.charCodeAt(0)), 'en-US', id), [wav, id]); return { ok: /weather|morning/i.test(r.text || ''), x: JSON.stringify(r) }; });
}
await step('letöltés gemma3-4b', async () => { await w.evaluate((id) => window.native.modelDownload(id), 'gemma3-4b'); const r = await w.evaluate(() => window.native.modelsList()); return { ok: r.models.find((m) => m.id === 'gemma3-4b').installed }; });
await step('helyi MI válasz', async () => { const r = await w.evaluate(() => window.native.aiAsk({ provider: 'gemma3-4b', kind: 'summary', transcript: 'Anna: Holnap 10-kor találkozzunk Budapesten a Nyugatinál?\nÉn: Rendben, hozom a jegyeket.' })); return { ok: (r.text || '').length > 10, x: JSON.stringify(r) }; });
await step('helyi MI fordítás', async () => { const r = await w.evaluate(() => window.native.aiAsk({ provider: 'gemma3-4b', kind: 'translate', to: 'Hungarian', transcript: 'Good morning! The weather is very nice today.' })); return { ok: /reggel|időjárás|idő/i.test(r.text || ''), x: JSON.stringify(r) }; });
await step('okos keresés terve', async () => { const r = await w.evaluate(() => window.native.aiAsk({ provider: 'gemma3-4b', kind: 'searchplan', transcript: 'mikor beszéltük meg Csabával az árat?' })); return { ok: /szavak/.test(r.text || ''), x: JSON.stringify(r) }; });
await step('olvasatlan-jelvény', async () => { await w.evaluate(() => { window.native.setBadge(5); window.native.bounce(); }); await w.waitForTimeout(1500); return { ok: true }; });
// bezárás után a háttérben marad; a második indítás előhozza
await step('bezárás után a háttérben fut', async () => { await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close()); await w.waitForTimeout(1500); const r = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((b) => b.isVisible())); return { ok: r.length === 1 && r[0] === false, x: JSON.stringify(r) }; });
await step('második indítás előhozza', async () => { const code = await new Promise((res) => { const p = spawn(exe, [], { env: { ...env, ELECTRON_RUN_AS_NODE: undefined } }); p.on('exit', res); setTimeout(() => res('fut'), 15000); }); const v = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible()); const alive = execFileSync('tasklist').toString().includes('tuwunel'); return { ok: code === 0 && v && alive, x: `${code} ${v} ${alive}` }; });
await app.close().catch(() => {});
await new Promise((r) => setTimeout(r, 4000));
const left = execFileSync('tasklist').toString().split('\n').filter((l) => /tuwunel|mautrix|llama|Scoop/i.test(l)).map((l) => l.split(/\s+/)[0]);
ok('kilépés után nem marad folyamat', left.length === 0, left.join(','));
process.exit(0);
