/* پنل مدیریت Tapbio — بدون سرور، فقط GitHub REST API + localStorage */
'use strict';

/* ---------- ابزارها ---------- */
const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
const LS = { token: 'tapbio_token', owner: 'tapbio_owner', repo: 'tapbio_repo', branch: 'tapbio_branch' };
const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const faDigits = s => String(s).replace(/[0-9]/g, d => FA_DIGITS[+d]);
const enDigits = s => String(s).replace(/[۰-۹]/g, d => FA_DIGITS.indexOf(d));
const esc = s => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
function toast(msg, isErr){
  const el = $('#toast'); el.textContent = msg; el.className = 'toast show' + (isErr ? ' error' : '');
  clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove('show'), 3200);
}

/* ---------- رنگ و کنتراست (WCAG AA) ---------- */
function hexToRgb(h){ h = h.replace('#',''); if(h.length===3) h = h.split('').map(c=>c+c).join(''); return [parseInt(h.slice(0,2),16), parseInt(h.slice(2,4),16), parseInt(h.slice(4,6),16)]; }
function rgbToHex([r,g,b]){ return '#' + [r,g,b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2,'0')).join(''); }
function lum(rgb){ const f = c => { c /= 255; return c <= 0.03928 ? c/12.92 : Math.pow((c+0.055)/1.055, 2.4); }; return 0.2126*f(rgb[0]) + 0.7152*f(rgb[1]) + 0.0722*f(rgb[2]); }
function contrast(a, b){ const l1 = lum(hexToRgb(a)), l2 = lum(hexToRgb(b)); return (Math.max(l1,l2)+0.05) / (Math.min(l1,l2)+0.05); }
function mix(hex, target, amt){ const a = hexToRgb(hex), t = hexToRgb(target); return rgbToHex(a.map((v,i) => v + (t[i]-v)*amt)); }
/* ---------- تم‌ها: ۸ تم آماده + شخصی‌سازی رنگ، فونت و شکل ---------- */
const THEMES = {
  light:    { label: 'روشن',   bg: '#eef3f6', ink: '#0B2A3D', accent: '#1E7EA0' },
  dark:     { label: 'تیره',   bg: '#0B2A3D', ink: '#E6F8FF', accent: '#4DB6D6' },
  warm:     { label: 'گرم',    bg: '#fbeee6', ink: '#402528', accent: '#9c4a2f' },
  forest:   { label: 'جنگلی',  bg: '#e9f2ec', ink: '#14261c', accent: '#2e7d5b' },
  rose:     { label: 'رز',     bg: '#fbeef2', ink: '#3d1424', accent: '#b8325f' },
  lavender: { label: 'بنفش',   bg: '#f1eefb', ink: '#241a3d', accent: '#6d4fc2' },
  gold:     { label: 'طلایی',  bg: '#17140c', ink: '#f5ead0', accent: '#c9a227' },
  mono:     { label: 'مینیمال', bg: '#f4f4f4', ink: '#111111', accent: '#111111' }
};
const SHAPES = {
  pill:  { btn: '99px', tile: '22px', card: '20px', panel: '26px', avatar: '50%' },
  soft:  { btn: '18px', tile: '16px', card: '16px', panel: '18px', avatar: '28%' },
  sharp: { btn: '8px',  tile: '8px',  card: '8px',  panel: '10px', avatar: '12%' }
};
const FONTS = {
  vazir:   { body: "'Vazirmatn',system-ui,sans-serif", head: "'Vazirmatn',system-ui,sans-serif" },
  lalezar: { body: "'Vazirmatn',system-ui,sans-serif", head: "'Lalezar','Vazirmatn',system-ui,sans-serif" },
  shabnam: { body: "'Shabnam',system-ui,sans-serif", head: "'Shabnam',system-ui,sans-serif" }
};
function fontLinks(font){
  const base = 'https://fonts.googleapis.com/css2?family=';
  if (font === 'lalezar') return `<link href="${base}Vazirmatn:wght@300;400;500;600;700&family=Lalezar&family=Cormorant+Garamond:wght@500;600&display=swap" rel="stylesheet">`;
  if (font === 'shabnam') return `<link href="${base}Shabnam:wght@300;400;500;700&family=Cormorant+Garamond:wght@500;600&display=swap" rel="stylesheet">`;
  return `<link href="${base}Vazirmatn:wght@300;400;500;600;700&family=Cormorant+Garamond:wght@500;600&display=swap" rel="stylesheet">`;
}
function isDarkBg(bg){ return lum(hexToRgb(bg)) < 0.35; }
/* رنگ را تا رسیدن به کنتراست ۴٫۵ به سمت سفید یا مشکی می‌برد — هر کدام بهتر شد */
function adjustForContrast(c, bg){
  if (contrast(c, bg) >= 4.5) return c;
  let toWhite = c, toBlack = c;
  for (let i = 0; i < 40 && contrast(toWhite, bg) < 4.5; i++) toWhite = mix(toWhite, '#ffffff', .09);
  for (let i = 0; i < 40 && contrast(toBlack, bg) < 4.5; i++) toBlack = mix(toBlack, '#000000', .09);
  const best = contrast(toWhite, bg) >= contrast(toBlack, bg) ? toWhite : toBlack;
  if (contrast(best, bg) >= 4.5) return best;
  return contrast('#ffffff', bg) >= contrast('#000000', bg) ? '#ffffff' : '#000000';
}
function adjustAccent(accent, bg){
  const c = /^#[0-9a-fA-F]{6}$/.test(accent) ? accent : '#1E7EA0';
  return adjustForContrast(c, bg);
}
function adjustInk(ink, bg, dark){
  const c = /^#[0-9a-fA-F]{6}$/.test(ink) ? ink : (dark ? '#E6F8FF' : '#0B2A3D');
  return adjustForContrast(c, bg);
}
/* همهٔ متغیرهای ظاهری صفحه از روی دادهٔ صفحه (تم + رنگ‌های سفارشی + فونت + شکل) ساخته می‌شود */
function themeVars(d){
  const preset = THEMES[d.theme] || THEMES.light;
  const bg = /^#[0-9a-fA-F]{6}$/.test(d.bgColor || '') ? d.bgColor : preset.bg;
  const dark = isDarkBg(bg);
  const ink = adjustInk(d.inkColor || preset.ink, bg, dark);
  const acc = adjustAccent(d.accent || preset.accent, bg, dark);
  const mut = mix(ink, bg, 0.45);
  const shD = mix(bg, '#000000', dark ? 0.45 : 0.13);
  const shL = mix(bg, '#ffffff', dark ? 0.18 : 0.85);
  const shape = SHAPES[d.shape] || SHAPES.pill;
  const font = FONTS[d.font] || FONTS.vazir;
  return `:root{--bg:${bg};--ink:${ink};--mut:${mut};--acc:${acc};--sh-d:${shD};--sh-l:${shL};--font-body:${font.body};--font-head:${font.head};--r-btn:${shape.btn};--r-tile:${shape.tile};--r-card:${shape.card};--r-panel:${shape.panel};--r-avatar:${shape.avatar};--ease:cubic-bezier(.22,1,.36,1)}`;
}
function themeColor(d){
  const preset = THEMES[d.theme] || THEMES.light;
  return /^#[0-9a-fA-F]{6}$/.test(d.bgColor || '') ? d.bgColor : preset.bg;
}

/* ---------- شماره موبایل ---------- */
function normalizePhone(raw){
  let d = enDigits(raw || '').replace(/\D/g, '');
  if (d.startsWith('0098')) d = d.slice(4);
  else if (d.startsWith('98') && d.length >= 12) d = d.slice(2);
  else if (d.startsWith('0')) d = d.slice(1);
  if (d.length !== 10 || !d.startsWith('9')) return null;
  return { digits: '0' + d, intl: '+98' + d, wa: '98' + d,
    display: faDigits('0' + d).replace(/^(\S{4})(\S{3})(\S{4})$/, '$1 $2 $3') };
}

/* ---------- آیکون‌های SVG ---------- */
const ICONS = {
  instagram: '<svg viewBox="0 0 24 24"><path d="M12 2.2c3.2 0 3.6 0 4.9.07 3.25.15 4.77 1.7 4.92 4.92.06 1.27.07 1.65.07 4.86s-.01 3.59-.07 4.86c-.15 3.22-1.66 4.77-4.92 4.92-1.3.06-1.7.07-4.9.07s-3.6-.01-4.9-.07c-3.26-.15-4.77-1.7-4.92-4.92C2.1 15.6 2.1 15.2 2.1 12s.01-3.59.07-4.86C2.32 3.92 3.83 2.37 7.1 2.22 8.4 2.2 8.8 2.2 12 2.2zm0 3.7a6.1 6.1 0 1 0 0 12.2 6.1 6.1 0 0 0 0-12.2zm0 10.06a3.96 3.96 0 1 1 0-7.92 3.96 3.96 0 0 1 0 7.92zm6.36-11.85a1.43 1.43 0 1 0 0 2.86 1.43 1.43 0 0 0 0-2.86z"/></svg>',
  telegram: '<svg viewBox="0 0 24 24"><path d="M21.9 4.6L18.8 19c-.23 1-.83 1.24-1.68.78l-4.65-3.43-2.24 2.16c-.25.25-.46.46-.94.46l.33-4.7L18.1 6.9c.37-.33-.08-.51-.58-.18L7 13.2 2.4 11.75c-1-.31-1.02-1-.21-1.48L20.2 3.8c.83-.3 1.55.2 1.7.8z"/></svg>',
  threads: '<svg viewBox="0 0 24 24"><text x="12" y="17.5" text-anchor="middle" font-size="15" font-family="Georgia, serif" fill="currentColor">@</text></svg>',
  phone: '<svg viewBox="0 0 24 24"><path d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z"/></svg>',
  pin: '<svg viewBox="0 0 24 24"><path d="M12 2C8.13 2 5 5.13 5 8.5c0 5.25 7 13 7 13s7-7.75 7-13C19 5.13 15.87 2 12 2zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path d="M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92s2.92-1.31 2.92-2.92-1.31-2.92-2.92-2.92z"/></svg>',
  contact: '<svg viewBox="0 0 24 24"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><path d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67V7z"/></svg>',
  whatsapp: '<svg viewBox="0 0 24 24"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22c5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.83 14.12c-.25.7-1.45 1.33-2.02 1.42-.52.08-1.17.11-1.89-.12-.44-.14-1-.32-1.71-.63-3.02-1.3-4.99-4.34-5.14-4.54-.15-.2-1.23-1.63-1.23-3.11 0-1.48.78-2.21 1.05-2.51.28-.3.6-.38.8-.38.2 0 .4 0 .58.01.18.01.44-.07.69.53.25.6.85 2.08.92 2.23.08.15.13.33.03.53-.1.2-.15.33-.3.5-.15.18-.32.4-.45.53-.15.15-.31.32-.13.62.18.3.8 1.32 1.71 2.14 1.18 1.05 2.17 1.38 2.47 1.53.3.15.48.13.65-.07.18-.2.75-.88.95-1.18.2-.3.4-.25.68-.15.28.1 1.78.84 2.08.99.3.15.5.23.58.35.07.13.07.75-.18 1.45z"/></svg>',
  eitaa: '<svg viewBox="0 0 24 24"><path d="M21.9 4.6L18.8 19c-.23 1-.83 1.24-1.68.78l-4.65-3.43-2.24 2.16c-.25.25-.46.46-.94.46l.33-4.7L18.1 6.9c.37-.33-.08-.51-.58-.18L7 13.2 2.4 11.75c-1-.31-1.02-1-.21-1.48L20.2 3.8c.83-.3 1.55.2 1.7.8z"/></svg>',
  rubika: '<svg viewBox="0 0 24 24"><rect x="2.5" y="4.5" width="19" height="15" rx="4.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M10 9l5 3-5 3z" fill="currentColor"/></svg>',
  soroush: '<svg viewBox="0 0 24 24"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  bale: '<svg viewBox="0 0 24 24"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 12l2 2 4-4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'
};
const SOCIAL_LINKS = {
  instagram: u => 'https://instagram.com/' + u,
  telegram: u => 'https://t.me/' + u,
  threads: u => 'https://www.threads.net/@' + u,
  eitaa: u => 'https://eitaa.com/' + u,
  rubika: u => 'https://rubika.ir/' + u,
  soroush: u => 'https://soroush.ir/' + u,
  bale: u => 'https://ble.ir/' + u
};
const SOCIAL_LABELS = { instagram: 'اینستاگرام', telegram: 'تلگرام', threads: 'تردز', eitaa: 'ایتا', rubika: 'روبیکا', soroush: 'سروش', bale: 'بله' };

/* ---------- نمایش دکمه‌ها و بخش‌ها ---------- */
/* هر کلید: true = نمایش، false = مخفی. نبودِ کلید در data.json قدیمی = نمایش (سازگار با قبل). */
const VIS_ITEMS = [
  { group: 'دکمه‌ها', key: 'whatsapp', label: 'رزرو نوبت در واتساپ' },
  { group: 'دکمه‌ها', key: 'call', label: 'تماس' },
  { group: 'دکمه‌ها', key: 'instagram', label: 'اینستاگرام' },
  { group: 'دکمه‌ها', key: 'threads', label: 'تردز' },
  { group: 'دکمه‌ها', key: 'neshan', label: 'مسیریابی با نشان' },
  { group: 'دکمه‌ها', key: 'share', label: 'اشتراک‌گذاری' },
  { group: 'دکمه‌ها', key: 'vcard', label: 'ذخیرهٔ مخاطب' },
  { group: 'دکمه‌ها', key: 'messengers', label: 'پنل پیام‌رسان‌ها' },
  { group: 'دکمه‌ها', key: 'phone', label: 'شماره تلفن (کپی)' },
  { group: 'دکمه‌ها', key: 'custom', label: 'دکمه‌های دلخواه' },
  { group: 'بخش‌ها', key: 'announcement', label: 'بنر اطلاع‌رسانی' },
  { group: 'بخش‌ها', key: 'services', label: 'خدمات و قیمت‌ها' },
  { group: 'بخش‌ها', key: 'portfolio', label: 'نمونه‌کارها' },
  { group: 'بخش‌ها', key: 'courses', label: 'دوره‌های آموزشی' },
  { group: 'بخش‌ها', key: 'reviews', label: 'نظر مشتری‌ها' },
  { group: 'بخش‌ها', key: 'about', label: 'درباره' },
  { group: 'بخش‌ها', key: 'contact', label: 'آدرس و ساعت کاری' }
];
const isVisible = (d, key) => !d.visible || d.visible[key] !== false;

/* ---------- وضعیت ---------- */
const cfg = {
  owner: localStorage.getItem(LS.owner) || 'tapbio',
  repo: localStorage.getItem(LS.repo) || 'tapbio.github.io',
  branch: localStorage.getItem(LS.branch) || 'main',
  token: localStorage.getItem(LS.token) || ''
};
let pages = [];           // [{slug, name, updatedAt}]
let pagesSha = null;      // sha فایل pages.json
let templateText = null;  // متن template.html
let editor = null;        // {isNew, slug, avatarBlob, avatarDataUrl, hasAvatar, avatarRemoved, customBtns}

/* ---------- GitHub REST API ---------- */
function b64encodeUtf8(str){
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
function b64decodeUtf8(b64){
  const bin = atob(b64.replace(/\n/g, ''));
  const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
  return new TextDecoder('utf-8').decode(bytes);
}
function blobToBase64(blob){
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1]);
    r.onerror = rej;
    r.readAsDataURL(blob);
  });
}
async function gh(method, path, body){
  const res = await fetch('https://api.github.com' + path, {
    method,
    headers: { 'Authorization': 'Bearer ' + cfg.token, 'Accept': 'application/vnd.github+json', 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch (e) {}
  if (!res.ok) throw new Error((json && json.message) || ('HTTP ' + res.status));
  return json;
}
async function getFile(path){
  try {
    const j = await gh('GET', `/repos/${cfg.owner}/${cfg.repo}/contents/${encodeURIComponent(path).replace(/%2F/g,'/')}?ref=${cfg.branch}`);
    if (Array.isArray(j)) return { isDir: true, items: j };
    return { content: b64decodeUtf8(j.content), sha: j.sha, size: j.size, isDir: false };
  } catch (e) { if (/404/.test(e.message)) return null; throw e; }
}
async function getFileRaw(path){
  try {
    const j = await gh('GET', `/repos/${cfg.owner}/${cfg.repo}/contents/${encodeURIComponent(path).replace(/%2F/g,'/')}?ref=${cfg.branch}`);
    if (Array.isArray(j)) return null;
    return { b64: j.content.replace(/\n/g, ''), sha: j.sha };
  } catch (e) { if (/404/.test(e.message)) return null; throw e; }
}
async function putFile(path, contentStr, message, sha){
  const body = { message, content: b64encodeUtf8(contentStr), branch: cfg.branch };
  if (sha) body.sha = sha;
  return gh('PUT', `/repos/${cfg.owner}/${cfg.repo}/contents/${encodeURIComponent(path).replace(/%2F/g,'/')}`, body);
}
async function putBinary(path, blob, message, sha){
  const body = { message, content: await blobToBase64(blob), branch: cfg.branch };
  if (sha) body.sha = sha;
  return gh('PUT', `/repos/${cfg.owner}/${cfg.repo}/contents/${encodeURIComponent(path).replace(/%2F/g,'/')}`, body);
}
async function deleteFile(path, sha, message){
  return gh('DELETE', `/repos/${cfg.owner}/${cfg.repo}/contents/${encodeURIComponent(path).replace(/%2F/g,'/')}`, { message, sha, branch: cfg.branch });
}
const siteBase = () => cfg.repo === cfg.owner + '.github.io' ? `https://${cfg.owner}.github.io` : `https://${cfg.owner}.github.io/${cfg.repo}`;
const pageUrl = slug => `${siteBase()}/${slug}/`;

/* ---------- ساخت HTML صفحه از قالب ---------- */
function buildVCard(d){
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', 'FN:' + d.nameFa, 'TEL;TYPE=CELL:' + d.phone.intl];
  if (d.instagram) lines.push('URL:https://instagram.com/' + d.instagram);
  if (d.hasAvatar) lines.push('PHOTO;URI:' + pageUrl(d.slug) + 'avatar.webp');
  lines.push('END:VCARD');
  return lines.join('\n');
}
function buildPageHTML(d, opts){
  const o = opts || {};
  const avatarSrc = o.avatarUrl || (d.hasAvatar ? 'avatar.webp' : null);
  const absAvatar = d.hasAvatar ? pageUrl(d.slug) + 'avatar.webp' : null;
  const titleTag = esc(d.nameFa) + (d.title ? ' | ' + esc(d.title) : '');
  const metaDesc = esc(d.desc || d.title || (d.nameFa + ' — ' + (d.title || '')));
  const waUrl = 'https://wa.me/' + d.phone.wa + (d.waText ? '?text=' + encodeURIComponent(d.waText) : '');
  const waBlock = isVisible(d, 'whatsapp')
    ? `<a class="btn btn-primary" href="${waUrl}" target="_blank" rel="noopener">${ICONS.whatsapp}رزرو نوبت در واتساپ</a>` : '';

  const avatarBlock = avatarSrc
    ? `<img src="${esc(avatarSrc)}" alt="${esc(d.nameFa)}" decoding="async">`
    : `<div class="avatar-initials">${esc(d.nameFa.trim().charAt(0))}</div>`;
  const nameEnBlock = d.nameEn ? `<div class="latin">${esc(d.nameEn.toUpperCase())}</div>` : '';
  const roleBlock = d.title ? `<p class="role"><b>${esc(d.title)}</b>${d.desc ? ' · ' + esc(d.desc) : ''}</p>` : (d.desc ? `<p class="role">${esc(d.desc)}</p>` : '');
  const descBlock = (d.title && d.desc) ? `<p class="desc">${esc(d.desc)}</p>` : '';
  const followersBlock = d.followers ? `<p class="proof">${faDigits(Number(d.followers).toLocaleString('en-US'))} دنبال‌کننده در اینستاگرام</p>` : '';
  const badgeBlock = d.badge ? `<span class="pill">${esc(d.badge)}</span>` : '';

  const tiles = [];
  if (isVisible(d, 'call')) tiles.push(`<a class="tile" href="tel:${d.phone.intl}">${ICONS.phone}تماس</a>`);
  if (d.instagram && isVisible(d, 'instagram')) tiles.push(`<a class="tile" href="${SOCIAL_LINKS.instagram(d.instagram)}" target="_blank" rel="noopener">${ICONS.instagram}اینستاگرام</a>`);
  if (d.threads && isVisible(d, 'threads')) tiles.push(`<a class="tile" href="${SOCIAL_LINKS.threads(d.threads)}" target="_blank" rel="noopener">${ICONS.threads}تردز</a>`);
  if (d.neshan && isVisible(d, 'neshan')) tiles.push(`<a class="tile" href="${esc(d.neshan)}" target="_blank" rel="noopener">${ICONS.pin}مسیریابی با نشان</a>`);
  if (isVisible(d, 'share')) tiles.push(`<button class="tile" type="button" id="shareBtn" aria-label="اشتراک‌گذاری">${ICONS.share}اشتراک‌گذاری</button>`);
  if (isVisible(d, 'vcard')) tiles.push(`<a class="tile" href="contact.vcf" download>${ICONS.contact}ذخیرهٔ مخاطب</a>`);

  const msgs = [];
  ['telegram', 'eitaa', 'rubika', 'soroush', 'bale'].forEach(k => {
    if (d[k]) msgs.push(`<a class="msg-btn" href="${SOCIAL_LINKS[k](d[k])}" target="_blank" rel="noopener">${ICONS[k]}${SOCIAL_LABELS[k]}</a>`);
  });
  const iranBlock = (msgs.length && isVisible(d, 'messengers'))
    ? `<div class="panel"><p class="panel-label">پیام‌رسان‌ها</p><div class="msg-grid">${msgs.join('')}</div></div>` : '';

  const customBlock = (isVisible(d, 'custom') && d.customBtns && d.customBtns.length)
    ? d.customBtns.map(b => `<a class="btn custom-btn" href="${esc(b.url)}" target="_blank" rel="noopener">${esc(b.title)}</a>`).join('\n  ') : '';

  const announceBar = (isVisible(d, 'announcement') && d.announcement) ? `<div class="announce">${esc(d.announcement)}</div>` : '';
  const servicesBlock = (isVisible(d, 'services') && d.services && d.services.length)
    ? `<div class="sec"><h2>خدمات و قیمت‌ها</h2><div class="svc">${d.services.map(s => `<div class="svc-row"><div><b>${esc(s.title)}</b></div>${(s.price || s.duration) ? `<div class="svc-price">${esc(s.price || '')}${s.duration ? `<small>${esc(s.duration)}</small>` : ''}</div>` : ''}</div>`).join('')}</div></div>` : '';
  const portfolioBlock = (isVisible(d, 'portfolio') && d.portfolio && d.portfolio.length)
    ? `<div class="sec"><h2>نمونه‌کارها</h2><div class="pf-grid">${d.portfolio.map(p => `<figure class="pf-item"><img src="${esc(p.src)}" alt="${esc(p.caption || d.nameFa)}" loading="lazy">${p.caption ? `<figcaption>${esc(p.caption)}</figcaption>` : ''}</figure>`).join('')}</div></div>` : '';
  const coursesBlock = (isVisible(d, 'courses') && d.courses && d.courses.length)
    ? `<div class="sec"><h2>دوره‌های آموزشی</h2><div class="course">${d.courses.map(c => `<div class="course-row"><b>${esc(c.title)}</b>${c.desc ? `<p>${esc(c.desc)}</p>` : ''}${c.price ? `<div class="c-price">${esc(c.price)}</div>` : ''}</div>`).join('')}</div></div>` : '';
  const reviewsBlock = (isVisible(d, 'reviews') && d.reviews && d.reviews.length)
    ? `<div class="sec"><h2>نظر مشتری‌ها</h2><div class="rev">${d.reviews.map(r => `<div class="rev-row"><p>«${esc(r.text)}»</p><b>— ${esc(r.name)}</b></div>`).join('')}</div></div>` : '';
  const aboutBlock = (isVisible(d, 'about') && d.about) ? `<div class="sec"><h2>درباره</h2><p class="about-p">${esc(d.about)}</p></div>` : '';
  const contactRows = [];
  if (d.address) contactRows.push(`<div class="c-row">${ICONS.pin}<span>${esc(d.address)}</span></div>`);
  if (d.hours) contactRows.push(`<div class="c-row">${ICONS.clock}<span>${esc(d.hours)}</span></div>`);
  const contactBlock = (isVisible(d, 'contact') && (contactRows.length || (d.neshan && isVisible(d, 'neshan'))))
    ? `<div class="sec"><h2>آدرس و ساعت کاری</h2><div class="contact">${contactRows.join('')}${(d.neshan && isVisible(d, 'neshan')) ? `<a class="btn neshan-btn" href="${esc(d.neshan)}" target="_blank" rel="noopener">${ICONS.pin}مسیریابی با نشان</a>` : ''}</div></div>` : '';

  const phoneBlock = isVisible(d, 'phone')
    ? `<button class="phone" type="button" id="copyPhone" aria-label="کپی شماره تلفن">${esc(d.phone.display)} · کپی شماره</button>` : '';

  const ogTags = absAvatar
    ? `<meta property="og:image" content="${absAvatar}">\n<meta property="og:image:width" content="400">\n<meta property="og:image:height" content="400">` : '';
  const faviconLink = absAvatar
    ? `<link rel="icon" type="image/webp" href="avatar.webp">`
    : `<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%230B2A3D'/%3E%3Ctext x='32' y='44' font-size='36' font-family='Georgia' fill='%23E6F8FF' text-anchor='middle'%3EZ%3C/text%3E%3C/svg%3E">`;

  let html = templateText;
  const rep = {
    '{{THEME_VARS}}': themeVars(d),
    '{{THEME_COLOR}}': themeColor(d),
    '{{FONT_LINKS}}': fontLinks(d.font || 'vazir'),
    '{{TITLE_TAG}}': titleTag,
    '{{META_DESC}}': metaDesc,
    '{{PAGE_URL}}': pageUrl(d.slug),
    '{{SITE_URL}}': siteBase() + '/',
    '{{OG_TAGS}}': ogTags,
    '{{FAVICON_LINK}}': faviconLink,
    '{{AVATAR_BLOCK}}': avatarBlock,
    '{{NAME_FA}}': esc(d.nameFa),
    '{{NAME_EN_BLOCK}}': nameEnBlock,
    '{{ROLE_BLOCK}}': roleBlock,
    '{{DESC_BLOCK}}': descBlock,
    '{{FOLLOWERS_BLOCK}}': followersBlock,
    '{{BADGE_BLOCK}}': badgeBlock,
    '{{WA_BLOCK}}': waBlock,
    '{{ICON_TILES}}': tiles.join(''),
    '{{IRAN_BLOCK}}': iranBlock,
    '{{CUSTOM_BLOCK}}': customBlock,
    '{{ANNOUNCE_BAR}}': announceBar,
    '{{SERVICES_BLOCK}}': servicesBlock,
    '{{PORTFOLIO_BLOCK}}': portfolioBlock,
    '{{COURSES_BLOCK}}': coursesBlock,
    '{{REVIEWS_BLOCK}}': reviewsBlock,
    '{{ABOUT_BLOCK}}': aboutBlock,
    '{{CONTACT_BLOCK}}': contactBlock,
    '{{PHONE_BLOCK}}': phoneBlock,
    '{{EXPIRES_AT}}': d.expiresAt || '',
    '{{PHONE_DIGITS}}': d.phone.digits
  };
  Object.keys(rep).forEach(k => { html = html.split(k).join(rep[k]); });
  return html;
}
async function loadTemplate(){
  if (templateText) return templateText;
  try {
    const res = await fetch('../template.html', { cache: 'no-cache' });
    if (res.ok) { templateText = await res.text(); return templateText; }
  } catch (e) {}
  const f = await getFile('template.html');
  if (!f) throw new Error('قالب template.html در ریپو پیدا نشد. اول فایل‌های پنل را در ریپو پوش کنید.');
  templateText = f.content;
  return templateText;
}

/* ---------- احراز هویت ---------- */
function showView(id){
  ['loginView', 'listView', 'editorView'].forEach(v => $('#' + v).classList.toggle('hidden', v !== id));
}
function updateRepoLabel(){ $('#repoLabel').textContent = cfg.owner + '/' + cfg.repo + ' @ ' + cfg.branch; }
async function connect(){
  const err = $('#loginError'); err.classList.add('hidden');
  cfg.owner = $('#ownerInput').value.trim();
  cfg.repo = $('#repoInput').value.trim();
  cfg.branch = $('#branchInput').value.trim() || 'main';
  cfg.token = $('#tokenInput').value.trim();
  if (!cfg.owner || !cfg.repo || !cfg.token){ err.textContent = 'Owner، نام ریپو و توکن هر سه لازم‌اند.'; err.classList.remove('hidden'); return; }
  const btn = $('#connectBtn'); btn.disabled = true; btn.textContent = 'در حال اتصال...';
  try {
    await gh('GET', `/repos/${cfg.owner}/${cfg.repo}`);
    localStorage.setItem(LS.owner, cfg.owner); localStorage.setItem(LS.repo, cfg.repo);
    localStorage.setItem(LS.branch, cfg.branch); localStorage.setItem(LS.token, cfg.token);
    updateRepoLabel(); showView('listView'); await loadPages(); await loadLicenses();
    toast('متصل شد');
  } catch (e) {
    err.textContent = 'اتصال ناموفق بود: ' + e.message + ' — توکن یا نام ریپو را بررسی کنید.';
    err.classList.remove('hidden');
  } finally { btn.disabled = false; btn.textContent = 'اتصال و ورود'; }
}
function logout(){
  localStorage.removeItem(LS.token); cfg.token = '';
  $('#tokenInput').value = '';
  showView('loginView');
  toast('توکن پاک شد و خارج شدید');
}

/* ---------- لیست صفحه‌ها ---------- */
async function loadPages(){
  const list = $('#pagesList'); list.innerHTML = '<p class="hint">در حال بارگذاری...</p>';
  try {
    const f = await getFile('pages.json');
    if (f) { pagesSha = f.sha; const data = JSON.parse(f.content); pages = Array.isArray(data.pages) ? data.pages : []; }
    else {
      pagesSha = null;
      const root = await getFile('');
      const dirs = (root && root.items ? root.items : []).filter(i => i.type === 'dir' && i.name !== 'admin');
      pages = dirs.map(d => ({ slug: d.name, name: d.name, updatedAt: '' }));
    }
  } catch (e) { pages = []; toast('خطا در خواندن لیست صفحه‌ها: ' + e.message, true); }
  renderList();
}
function renderList(){
  const q = ($('#searchInput').value || '').trim().toLowerCase();
  const filtered = pages.filter(p => !q || p.slug.toLowerCase().includes(q) || (p.name || '').includes(q));
  $('#pageCount').textContent = '(' + faDigits(pages.length) + ' صفحه)';
  $('#emptyState').classList.toggle('hidden', pages.length > 0);
  const list = $('#pagesList'); list.innerHTML = '';
  filtered.forEach(p => {
    const card = document.createElement('div'); card.className = 'page-card';
    const url = pageUrl(p.slug);
    card.innerHTML = `
      <img class="avatar-mini" src="${url}avatar.webp" alt="" onerror="this.outerHTML='<span class=\\'avatar-mini initials\\'>${esc((p.name || p.slug).trim().charAt(0))}</span>'">
      <div class="page-info"><b>${esc(p.name || p.slug)}</b><span class="slug">${esc(url)}</span></div>
      <div class="page-actions">
        <a class="btn sm ghost" href="${url}" target="_blank" rel="noopener">مشاهده</a>
        <button class="btn sm ghost" data-act="copy">کپی آدرس</button>
        <button class="btn sm ghost" data-act="qr">QR</button>
        <button class="btn sm ghost" data-act="edit">ویرایش</button>
        <button class="btn sm ghost" data-act="dup">کپی</button>
        <button class="btn sm ghost danger" data-act="del">حذف</button>
      </div>`;
    card.querySelector('[data-act=copy]').onclick = async () => {
      try { await navigator.clipboard.writeText(url); toast('آدرس کپی شد'); }
      catch (e) { toast(url, false); }
    };
    card.querySelector('[data-act=qr]').onclick = () => openQr(p);
    card.querySelector('[data-act=edit]').onclick = () => openEdit(p.slug);
    card.querySelector('[data-act=dup]').onclick = () => openDuplicate(p.slug);
    card.querySelector('[data-act=del]').onclick = () => askDelete(p);
    list.appendChild(card);
  });
  if (!filtered.length && pages.length) list.innerHTML = '<p class="hint">چیزی پیدا نشد.</p>';
}
async function savePagesJson(){
  await putFile('pages.json', JSON.stringify({ pages }, null, 2), 'Update pages.json', pagesSha);
  const f = await getFile('pages.json'); if (f) pagesSha = f.sha;
}
function upsertPageEntry(slug, name){
  const i = pages.findIndex(p => p.slug === slug);
  const entry = { slug, name, updatedAt: new Date().toISOString() };
  if (i >= 0) pages[i] = entry; else pages.unshift(entry);
}

/* ---------- لایسنس‌ها ---------- */
const LIC_PLANS = {
  '1m': { label: '۱ ماهه', months: 1 },
  '3m': { label: '۳ ماهه', months: 3 },
  '6m': { label: '۶ ماهه', months: 6 },
  '12m': { label: '۱ ساله', months: 12 },
  'life': { label: 'دائمی', months: 0 }
};
const LIC_KEY_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function genLicenseKey(){
  let s = '';
  for (let i = 0; i < 12; i++) s += LIC_KEY_CHARS[Math.floor(Math.random() * LIC_KEY_CHARS.length)];
  return 'TAPBIO-' + s.slice(0, 4) + '-' + s.slice(4, 8) + '-' + s.slice(8, 12);
}
async function sha256Hex(str){
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}
let licenses = [];
let licensesSha = null;
const ISSUED_KEYS = 'tapbio_issued_keys';
function issuedKeys(){ try { return JSON.parse(localStorage.getItem(ISSUED_KEYS) || '{}'); } catch (e) { return {}; } }
function saveIssuedKey(hash, key){
  const m = issuedKeys(); m[hash] = key; localStorage.setItem(ISSUED_KEYS, JSON.stringify(m));
}
function licenseStatus(lic){
  if (lic.status === 'revoked') return 'revoked';
  if (lic.expiresAt && Date.parse(lic.expiresAt) <= Date.now()) return 'expired';
  return 'active';
}
function licenseDaysLeft(lic){
  if (!lic.expiresAt) return null;
  return Math.ceil((Date.parse(lic.expiresAt) - Date.now()) / 86400000);
}
async function loadLicenses(){
  try {
    const f = await getFile('licenses.json');
    if (f) { licensesSha = f.sha; const data = JSON.parse(f.content); licenses = Array.isArray(data.licenses) ? data.licenses : []; }
    else { licensesSha = null; licenses = []; }
  } catch (e) { licenses = []; }
  renderLicenses();
}
async function saveLicensesJson(){
  await putFile('licenses.json', JSON.stringify({ licenses }, null, 2), 'Update licenses.json', licensesSha);
  const f = await getFile('licenses.json'); if (f) licensesSha = f.sha;
}
function renderLicenses(){
  const box = $('#licensesList'); if (!box) return;
  const keys = issuedKeys();
  box.innerHTML = '';
  if (!licenses.length) { box.innerHTML = '<p class="hint">هنوز لایسنسی نساخته‌اید.</p>'; return; }
  licenses.forEach(lic => {
    const st = licenseStatus(lic);
    const days = licenseDaysLeft(lic);
    const stLabel = st === 'active' ? 'فعال' : st === 'expired' ? 'منقضی' : 'لغوشده';
    const daysLabel = !lic.expiresAt ? 'بدون انقضا' : days > 0 ? faDigits(days) + ' روز مانده' : days === 0 ? 'امروز منقضی می‌شود' : 'منقضی شده';
    const keyShown = keys[lic.keyHash] || ('••••-••••-' + lic.keyHash.slice(0, 4));
    const div = document.createElement('div'); div.className = 'lic-card ' + st;
    div.innerHTML = `
      <div class="lic-info">
        <b>${esc(lic.business || lic.slug)}</b>
        <span class="lic-key" dir="ltr">${esc(keyShown)}</span>
        <span class="hint small">${esc(lic.slug)} · ${esc((LIC_PLANS[lic.plan] || {}).label || lic.plan)} · ${lic.expiresAt ? 'تا ' + esc(new Date(lic.expiresAt).toLocaleDateString('fa-IR')) : 'دائمی'} · ${daysLabel}</span>
      </div>
      <span class="lic-badge ${st}">${stLabel}</span>
      <div class="lic-actions">
        ${keys[lic.keyHash] ? `<button class="btn sm ghost" data-act="copy">کپی کلید</button>` : ''}
        <button class="btn sm ghost" data-act="renew1">تمدید ۱ ماهه</button>
        <button class="btn sm ghost" data-act="renew12">تمدید ۱ ساله</button>
        ${st === 'active' ? `<button class="btn sm ghost" data-act="deact">غیرفعال</button>` : `<button class="btn sm ghost" data-act="react">فعال‌سازی</button>`}
        <button class="btn sm ghost danger" data-act="del">حذف</button>
      </div>`;
    const q = s => div.querySelector(`[data-act=${s}]`);
    if (q('copy')) q('copy').onclick = async () => { try { await navigator.clipboard.writeText(keys[lic.keyHash]); toast('کلید کپی شد'); } catch (e) {} };
    q('renew1').onclick = () => renewLicense(lic.keyHash, 1);
    q('renew12').onclick = () => renewLicense(lic.keyHash, 12);
    if (q('deact')) q('deact').onclick = () => setLicenseStatus(lic.keyHash, 'revoked');
    if (q('react')) q('react').onclick = () => setLicenseStatus(lic.keyHash, 'active');
    q('del').onclick = () => deleteLicense(lic.keyHash);
    box.appendChild(div);
  });
}
async function createLicense(){
  const business = $('#lic_business').value.trim();
  const slug = $('#lic_slug').value.trim().toLowerCase();
  const plan = $('#lic_plan').value;
  if (!business || !slug) { toast('نام کسب‌وکار و slug لازم‌اند.', true); return; }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) { toast('slug معتبر نیست.', true); return; }
  if (licenses.some(l => l.slug === slug && licenseStatus(l) === 'active')) { toast('برای این slug یک لایسنس فعال وجود دارد.', true); return; }
  const key = genLicenseKey();
  const hash = await sha256Hex(key);
  const now = new Date();
  const months = LIC_PLANS[plan].months;
  const exp = months ? new Date(now.getFullYear(), now.getMonth() + months, now.getDate()) : null;
  const lic = { keyHash: hash, business, slug, plan, createdAt: now.toISOString(), expiresAt: exp ? exp.toISOString() : null, status: 'active' };
  licenses.unshift(lic);
  const btn = $('#createLicBtn'); btn.disabled = true; btn.textContent = 'در حال ذخیره...';
  try {
    await saveLicensesJson();
    saveIssuedKey(hash, key);
    await stampPageExpiry(slug, lic.expiresAt);
    $('#licResult').classList.remove('hidden');
    $('#licResultKey').textContent = key;
    $('#lic_business').value = ''; $('#lic_slug').value = '';
    renderLicenses();
    toast('لایسنس ساخته شد — کلید را کپی کنید و برای مشتری بفرستید');
  } catch (e) { licenses.shift(); toast('خطا: ' + e.message, true); }
  finally { btn.disabled = false; btn.textContent = 'ساخت لایسنس'; }
}
/* انقضای لایسنس را روی صفحهٔ مربوطه ثبت می‌کند (صفحه نداشته باشد کاری نمی‌کند) */
async function stampPageExpiry(slug, expiresAt){
  try {
    const f = await getFile(slug + '/data.json');
    if (!f) return;
    const d = JSON.parse(f.content);
    const phoneObj = normalizePhone(d.phoneDigits || d.phone || '');
    if (!phoneObj) return;
    d.phone = phoneObj;
    if (expiresAt) d.expiresAt = expiresAt; else delete d.expiresAt;
    const dataToSave = { ...d, phone: phoneObj.digits };
    delete dataToSave.phoneDigits;
    const html = buildPageHTML(d, { avatarUrl: d.hasAvatar ? 'avatar.webp' : null });
    await putFile(slug + '/data.json', JSON.stringify(dataToSave, null, 2), `Stamp license expiry ${slug}`, f.sha);
    const exHtml = await getFile(slug + '/index.html');
    await putFile(slug + '/index.html', html, `Stamp license expiry ${slug}`, exHtml ? exHtml.sha : undefined);
  } catch (e) { toast('خطا در ثبت انقضا روی صفحه: ' + e.message, true); }
}
function buildExpiredHTML(name){
  return `<!DOCTYPE html><html lang="fa" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${esc(name)} — غیرفعال</title><style>body{margin:0;min-height:100dvh;display:grid;place-items:center;background:#eef3f6;color:#0B2A3D;font-family:'Vazirmatn',system-ui,sans-serif}.card{text-align:center;padding:32px}h1{font-size:22px}p{color:#54748a}</style></head><body><!-- data-expired="1" --><div class="card"><h1>${esc(name)}</h1><p>این صفحه موقتاً غیرفعال شده است.</p><p>برای تمدید با پشتیبانی تماس بگیرید.</p></div></body></html>`;
}
async function deactivatePage(slug){
  const ex = await getFile(slug + '/index.html');
  if (!ex) return;
  if (ex.content.includes('data-expired="1"')) return;
  let name = slug;
  try {
    const f = await getFile(slug + '/data.json');
    if (f) name = JSON.parse(f.content).nameFa || slug;
  } catch (e) {}
  await putFile(slug + '/index.html', buildExpiredHTML(name), `Deactivate expired page ${slug}`, ex.sha);
}
async function sweepExpired(){
  const btn = $('#sweepBtn'); btn.disabled = true; btn.textContent = 'در حال بررسی...';
  let n = 0;
  try {
    for (const lic of licenses) {
      if (licenseStatus(lic) === 'expired') { await deactivatePage(lic.slug); n++; }
    }
    toast(n ? faDigits(n) + ' صفحهٔ منقضی غیرفعال شد' : 'صفحهٔ منقضی پیدا نشد');
  } catch (e) { toast('خطا: ' + e.message, true); }
  finally { btn.disabled = false; btn.textContent = 'بررسی انقضاها و غیرفعال‌سازی'; }
}
async function renewLicense(hash, months){
  const lic = licenses.find(l => l.keyHash === hash); if (!lic) return;
  const base = lic.expiresAt && Date.parse(lic.expiresAt) > Date.now() ? new Date(lic.expiresAt) : new Date();
  const exp = new Date(base.getFullYear(), base.getMonth() + months, base.getDate());
  lic.expiresAt = exp.toISOString(); lic.status = 'active';
  try {
    await saveLicensesJson();
    await stampPageExpiry(lic.slug, lic.expiresAt);
    renderLicenses();
    toast('تمدید شد و صفحه دوباره فعال شد');
  } catch (e) { toast('خطا: ' + e.message, true); }
}
async function setLicenseStatus(hash, status){
  const lic = licenses.find(l => l.keyHash === hash); if (!lic) return;
  lic.status = status;
  try {
    await saveLicensesJson();
    if (status === 'revoked') await deactivatePage(lic.slug);
    else await stampPageExpiry(lic.slug, lic.expiresAt);
    renderLicenses();
    toast(status === 'revoked' ? 'لایسنس لغو و صفحه غیرفعال شد' : 'لایسنس فعال و صفحه بازنشر شد');
  } catch (e) { toast('خطا: ' + e.message, true); }
}
async function deleteLicense(hash){
  const lic = licenses.find(l => l.keyHash === hash); if (!lic) return;
  if (!confirm(`لایسنس «${lic.business || lic.slug}» حذف شود؟ صفحه به حالت بدون انقضا برمی‌گردد.`)) return;
  licenses = licenses.filter(l => l.keyHash !== hash);
  try {
    await saveLicensesJson();
    await stampPageExpiry(lic.slug, null);
    renderLicenses();
    toast('لایسنس حذف شد');
  } catch (e) { toast('خطا: ' + e.message, true); }
}
/* کد تغییراتی که مشتری از پنل خودش فرستاده را بارگذاری می‌کند */
function importCustomerCode(){
  const raw = $('#importCode').value.trim();
  if (!raw) { toast('کد تغییرات را وارد کنید.', true); return; }
  try {
    const json = new TextDecoder('utf-8').decode(Uint8Array.from(atob(raw.replace(/\s/g, '')), c => c.charCodeAt(0)));
    const d = JSON.parse(json);
    if (!d.slug || !d.nameFa) throw new Error('کد معتبر نیست.');
    d.phone = normalizePhone(d.phoneDigits || d.phone || '');
    if (!d.phone) throw new Error('شمارهٔ موبایل در کد معتبر نیست.');
    openEditor(d, !pages.some(p => p.slug === d.slug));
    toast('تغییرات بارگذاری شد — بررسی کنید و «ذخیره و انتشار» را بزنید');
  } catch (e) { toast('کد خوانده نشد: ' + e.message, true); }
}

/* ---------- ویرایشگر ---------- */
const FIELD_IDS = ['nameFa', 'nameEn', 'title', 'desc', 'badge', 'phone', 'waText', 'followers',
  'instagram', 'telegram', 'threads', 'eitaa', 'rubika', 'soroush', 'bale', 'neshan',
  'address', 'hours', 'about', 'announcement'];
function blankData(){
  return { nameFa: '', nameEn: '', title: '', desc: '', badge: '', slug: '', phone: null,
    waText: '', followers: '', instagram: '', telegram: '', threads: '', eitaa: '', rubika: '',
    soroush: '', bale: '', neshan: '', address: '', hours: '', about: '', announcement: '',
    services: [], portfolio: [], courses: [], reviews: [], visible: {},
    accent: '#1E7EA0', bgColor: '', inkColor: '', font: 'vazir', shape: 'pill',
    theme: 'light', customBtns: [], hasAvatar: false };
}
function collectForm(){
  const d = blankData();
  FIELD_IDS.forEach(k => { d[k] = $('#f_' + k).value.trim(); });
  d.slug = $('#f_slug').value.trim().toLowerCase();
  d.accent = $('#f_accent').value;
  d.bgColor = $('#f_bg').value;
  d.inkColor = $('#f_ink').value;
  d.theme = (document.querySelector('input[name=theme]:checked') || {}).value || 'light';
  d.font = (document.querySelector('input[name=font]:checked') || {}).value || 'vazir';
  d.shape = (document.querySelector('input[name=shape]:checked') || {}).value || 'pill';
  d.followers = d.followers ? parseInt(enDigits(d.followers), 10) || '' : '';
  d.phone = normalizePhone(d.phone);
  d.customBtns = editor.customBtns.filter(b => b.title && b.url).map(b => ({ title: b.title, url: b.url }));
  d.services = editor.services.filter(s => s.title).map(s => ({ title: s.title, price: s.price || '', duration: s.duration || '' }));
  d.courses = editor.courses.filter(c => c.title).map(c => ({ title: c.title, price: c.price || '', desc: c.desc || '' }));
  d.reviews = editor.reviews.filter(r => r.name && r.text).map(r => ({ name: r.name, text: r.text }));
  d.portfolio = editor.portfolio.map(p => ({ src: p.dataUrl || p.src || '', caption: p.caption || '', blob: p.blob || null }));
  d.visible = {};
  VIS_ITEMS.forEach(it => { const el = $('#vis_' + it.key); d.visible[it.key] = el ? el.checked : true; });
  d.expiresAt = editor.expiresAt || '';
  d.hasAvatar = editor.hasAvatar;
  return d;
}
function fillForm(d){
  FIELD_IDS.forEach(k => { const el = $('#f_' + k); if (el) el.value = d[k] ?? ''; });
  VIS_ITEMS.forEach(it => { const el = $('#vis_' + it.key); if (el) el.checked = isVisible(d, it.key); });
  $('#f_slug').value = d.slug || '';
  const preset = THEMES[d.theme] || THEMES.light;
  $('#f_accent').value = d.accent || preset.accent;
  $('#f_bg').value = d.bgColor || preset.bg;
  $('#f_ink').value = d.inkColor || preset.ink;
  $('#accentHex').textContent = $('#f_accent').value;
  $('#bgHex').textContent = $('#f_bg').value;
  $('#inkHex').textContent = $('#f_ink').value;
  const radio = document.querySelector(`input[name=theme][value="${d.theme || 'light'}"]`);
  if (radio) radio.checked = true;
  const fontRadio = document.querySelector(`input[name=font][value="${d.font || 'vazir'}"]`);
  if (fontRadio) fontRadio.checked = true;
  const shapeRadio = document.querySelector(`input[name=shape][value="${d.shape || 'pill'}"]`);
  if (shapeRadio) shapeRadio.checked = true;
  editor.customBtns = (d.customBtns || []).map(b => ({ ...b }));
  renderCustomBtns();
  renderListEditors();
  if (d.hasAvatar) setAvatarPreview(pageUrl(d.slug) + 'avatar.webp'); else setAvatarPreview(null);
}
function setAvatarPreview(src){
  const img = $('#avatarPreview');
  if (src) { img.src = src; img.classList.remove('hidden'); $('#removeAvatarBtn').classList.remove('hidden'); }
  else { img.removeAttribute('src'); img.classList.add('hidden'); $('#removeAvatarBtn').classList.add('hidden'); }
}
function renderCustomBtns(){
  const box = $('#customBtns'); box.innerHTML = '';
  editor.customBtns.forEach((b, i) => {
    const row = document.createElement('div'); row.className = 'custom-row';
    row.innerHTML = `
      <input type="text" placeholder="عنوان دکمه" value="${esc(b.title)}">
      <input type="text" placeholder="https://..." dir="ltr" value="${esc(b.url)}">
      <button class="icon-btn" type="button" title="بالا" ${i === 0 ? 'disabled' : ''}>↑</button>
      <button class="icon-btn" type="button" title="پایین" ${i === editor.customBtns.length - 1 ? 'disabled' : ''}>↓</button>
      <button class="icon-btn danger" type="button" title="حذف">✕</button>`;
    const [tInput, uInput, upBtn, downBtn, delBtn] = row.querySelectorAll('input, button');
    tInput.oninput = () => { b.title = tInput.value; updatePreview(); };
    uInput.oninput = () => { b.url = uInput.value; updatePreview(); };
    upBtn.onclick = () => { [editor.customBtns[i-1], editor.customBtns[i]] = [editor.customBtns[i], editor.customBtns[i-1]]; renderCustomBtns(); updatePreview(); };
    downBtn.onclick = () => { [editor.customBtns[i+1], editor.customBtns[i]] = [editor.customBtns[i], editor.customBtns[i+1]]; renderCustomBtns(); updatePreview(); };
    delBtn.onclick = () => { editor.customBtns.splice(i, 1); renderCustomBtns(); updatePreview(); };
    box.appendChild(row);
  });
}
/* ---------- ویرایشگر لیست‌ها: خدمات، دوره‌ها، نظرات، نمونه‌کار ---------- */
function renderListEditors(){
  renderServices(); renderCourses(); renderReviews(); renderPortfolio();
}
function renderServices(){
  const box = $('#servicesRows'); box.innerHTML = '';
  editor.services.forEach((s, i) => {
    const row = document.createElement('div'); row.className = 'list-row';
    row.innerHTML = `
      <input type="text" placeholder="نام خدمت" value="${esc(s.title || '')}">
      <input type="text" placeholder="قیمت" value="${esc(s.price || '')}">
      <input type="text" placeholder="مدت (مثل ۲ ساعت)" value="${esc(s.duration || '')}">
      <button class="icon-btn" type="button" title="بالا" ${i === 0 ? 'disabled' : ''}>↑</button>
      <button class="icon-btn" type="button" title="پایین" ${i === editor.services.length - 1 ? 'disabled' : ''}>↓</button>
      <button class="icon-btn danger" type="button" title="حذف">✕</button>`;
    const [tInput, pInput, dInput, upBtn, downBtn, delBtn] = row.querySelectorAll('input, button');
    tInput.oninput = () => { s.title = tInput.value; updatePreview(); };
    pInput.oninput = () => { s.price = pInput.value; updatePreview(); };
    dInput.oninput = () => { s.duration = dInput.value; updatePreview(); };
    upBtn.onclick = () => { [editor.services[i-1], editor.services[i]] = [editor.services[i], editor.services[i-1]]; renderServices(); updatePreview(); };
    downBtn.onclick = () => { [editor.services[i+1], editor.services[i]] = [editor.services[i], editor.services[i+1]]; renderServices(); updatePreview(); };
    delBtn.onclick = () => { editor.services.splice(i, 1); renderServices(); updatePreview(); };
    box.appendChild(row);
  });
}
function renderCourses(){
  const box = $('#coursesRows'); box.innerHTML = '';
  editor.courses.forEach((c, i) => {
    const row = document.createElement('div'); row.className = 'list-row';
    row.innerHTML = `
      <input type="text" placeholder="نام دوره" value="${esc(c.title || '')}">
      <input type="text" placeholder="قیمت" value="${esc(c.price || '')}">
      <input type="text" placeholder="توضیح کوتاه" value="${esc(c.desc || '')}">
      <button class="icon-btn" type="button" title="بالا" ${i === 0 ? 'disabled' : ''}>↑</button>
      <button class="icon-btn" type="button" title="پایین" ${i === editor.courses.length - 1 ? 'disabled' : ''}>↓</button>
      <button class="icon-btn danger" type="button" title="حذف">✕</button>`;
    const [tInput, pInput, dInput, upBtn, downBtn, delBtn] = row.querySelectorAll('input, button');
    tInput.oninput = () => { c.title = tInput.value; updatePreview(); };
    pInput.oninput = () => { c.price = pInput.value; updatePreview(); };
    dInput.oninput = () => { c.desc = dInput.value; updatePreview(); };
    upBtn.onclick = () => { [editor.courses[i-1], editor.courses[i]] = [editor.courses[i], editor.courses[i-1]]; renderCourses(); updatePreview(); };
    downBtn.onclick = () => { [editor.courses[i+1], editor.courses[i]] = [editor.courses[i], editor.courses[i+1]]; renderCourses(); updatePreview(); };
    delBtn.onclick = () => { editor.courses.splice(i, 1); renderCourses(); updatePreview(); };
    box.appendChild(row);
  });
}
function renderReviews(){
  const box = $('#reviewsRows'); box.innerHTML = '';
  editor.reviews.forEach((r, i) => {
    const row = document.createElement('div'); row.className = 'list-row';
    row.innerHTML = `
      <input type="text" placeholder="نام مشتری" value="${esc(r.name || '')}">
      <input type="text" placeholder="متن نظر" value="${esc(r.text || '')}">
      <button class="icon-btn" type="button" title="بالا" ${i === 0 ? 'disabled' : ''}>↑</button>
      <button class="icon-btn" type="button" title="پایین" ${i === editor.reviews.length - 1 ? 'disabled' : ''}>↓</button>
      <button class="icon-btn danger" type="button" title="حذف">✕</button>`;
    const [nInput, tInput, upBtn, downBtn, delBtn] = row.querySelectorAll('input, button');
    nInput.oninput = () => { r.name = nInput.value; updatePreview(); };
    tInput.oninput = () => { r.text = tInput.value; updatePreview(); };
    upBtn.onclick = () => { [editor.reviews[i-1], editor.reviews[i]] = [editor.reviews[i], editor.reviews[i-1]]; renderReviews(); updatePreview(); };
    downBtn.onclick = () => { [editor.reviews[i+1], editor.reviews[i]] = [editor.reviews[i], editor.reviews[i+1]]; renderReviews(); updatePreview(); };
    delBtn.onclick = () => { editor.reviews.splice(i, 1); renderReviews(); updatePreview(); };
    box.appendChild(row);
  });
}
function renderPortfolio(){
  const box = $('#portfolioGrid'); box.innerHTML = '';
  editor.portfolio.forEach((p, i) => {
    const src = p.dataUrl || (p.src ? pageUrl(editor.slug) + p.src : '');
    const div = document.createElement('div'); div.className = 'pf-edit';
    div.innerHTML = `${src ? `<img src="${esc(src)}" alt="">` : '<span class="pf-empty">بدون عکس</span>'}<input type="text" placeholder="توضیح عکس (اختیاری)" value="${esc(p.caption || '')}"><button class="icon-btn danger" type="button" title="حذف">✕</button>`;
    const [capInput, delBtn] = div.querySelectorAll('input, button');
    capInput.oninput = () => { p.caption = capInput.value; updatePreview(); };
    delBtn.onclick = () => {
      if (p.src) editor.portfolioRemoved.push(p.src);
      editor.portfolio.splice(i, 1); renderPortfolio(); updatePreview();
    };
    box.appendChild(div);
  });
}
function validateSlug(slug, isNew){
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return 'slug فقط حروف کوچک انگلیسی، عدد و خط تیره باشد (بدون فاصله و خط تیره در ابتدا/انتها).';
  if (isNew && pages.some(p => p.slug === slug)) return 'این slug تکراری است؛ یکی دیگر انتخاب کنید.';
  return '';
}
const updatePreview = debounce(async () => {
  if (!editor) return;
  try {
    await loadTemplate();
    const d = collectForm();
    if (!d.nameFa && !d.slug) { $('#previewFrame').srcdoc = '<p style="font-family:Vazirmatn;padding:30px;color:#888;text-align:center">فرم را پر کنید تا پیش‌نمایش دیده شود.</p>'; return; }
    if (!d.nameFa) d.nameFa = 'نام کسب‌وکار';
    if (!d.phone) d.phone = { digits: '09120000000', intl: '+989120000000', wa: '989120000000', display: '۰۹۱۲ ۰۰۰ ۰۰۰۰' };
    if (!d.slug) d.slug = 'preview';
    const avatarUrl = editor.avatarDataUrl || (d.hasAvatar ? pageUrl(d.slug) + 'avatar.webp' : null);
    $('#previewFrame').srcdoc = buildPageHTML(d, { avatarUrl });
  } catch (e) { /* پیش‌نمایش خطا را نادیده می‌گیرد؛ خطا هنگام ذخیره نمایش داده می‌شود */ }
}, 300);
function openEditor(d, isNew){
  editor = { isNew, slug: d.slug, avatarBlob: null, avatarDataUrl: null, hasAvatar: !!d.hasAvatar, avatarRemoved: false, customBtns: [], services: (d.services || []).map(s => ({ ...s })), courses: (d.courses || []).map(c => ({ ...c })), reviews: (d.reviews || []).map(r => ({ ...r })), portfolio: (d.portfolio || []).map(p => ({ src: p.src || '', caption: p.caption || '', blob: null, dataUrl: null })), portfolioRemoved: [], expiresAt: d.expiresAt || null };
  $('#editorTitle').textContent = isNew ? 'صفحهٔ جدید' : 'ویرایش: ' + (d.nameFa || d.slug);
  $('#f_slug').disabled = !isNew;
  fillForm(d);
  showView('editorView');
  updatePreview();
}
function openNew(){ openEditor(blankData(), true); }
async function openEdit(slug){
  toast('در حال بارگذاری...');
  try {
    await loadTemplate();
    const f = await getFile(slug + '/data.json');
    if (!f) { toast('data.json این صفحه پیدا نشد.', true); return; }
    const d = JSON.parse(f.content);
    d.phone = normalizePhone(d.phoneDigits || d.phone || '');
    openEditor(d, false);
  } catch (e) { toast('خطا در بارگذاری صفحه: ' + e.message, true); }
}
async function openDuplicate(slug){
  toast('در حال بارگذاری...');
  try {
    await loadTemplate();
    const f = await getFile(slug + '/data.json');
    if (!f) { toast('data.json این صفحه پیدا نشد.', true); return; }
    const d = JSON.parse(f.content);
    d.phone = normalizePhone(d.phoneDigits || d.phone || '');
    const raw = await getFileRaw(slug + '/avatar.webp');
    openEditor(d, true);
    $('#f_slug').value = '';
    $('#editorTitle').textContent = 'کپی از: ' + (d.nameFa || slug) + ' — یک slug جدید وارد کنید';
    if (raw) {
      const bytes = Uint8Array.from(atob(raw.b64), c => c.charCodeAt(0));
      editor.avatarBlob = new Blob([bytes], { type: 'image/webp' });
      editor.avatarDataUrl = 'data:image/webp;base64,' + raw.b64;
      editor.hasAvatar = true;
      setAvatarPreview(editor.avatarDataUrl);
    }
    for (const it of (d.portfolio || [])) {
      if (!it.src) continue;
      const rawP = await getFileRaw(slug + '/' + it.src);
      if (rawP) {
        const bytes = Uint8Array.from(atob(rawP.b64), c => c.charCodeAt(0));
        const item = editor.portfolio.find(x => x.src === it.src);
        if (item) { item.blob = new Blob([bytes], { type: 'image/webp' }); item.dataUrl = 'data:image/webp;base64,' + rawP.b64; item.src = ''; }
      }
    }
    renderPortfolio();
    updatePreview();
  } catch (e) { toast('خطا در کپی گرفتن: ' + e.message, true); }
}

/* ---------- عکس: کراپ مربعی + WebP ---------- */
function processAvatar(file){
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const side = Math.min(img.width, img.height);
      const sx = (img.width - side) / 2, sy = (img.height - side) / 2;
      const canvas = document.createElement('canvas');
      canvas.width = 400; canvas.height = 400;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, sx, sy, side, side, 0, 0, 400, 400);
      canvas.toBlob(b => {
        if (!b) return reject(new Error('فشرده‌سازی عکس ناموفق بود.'));
        resolve({ blob: b, dataUrl: canvas.toDataURL('image/webp', 0.85) });
      }, 'image/webp', 0.85);
    };
    img.onerror = () => reject(new Error('خواندن فایل عکس ناموفق بود.'));
    img.src = URL.createObjectURL(file);
  });
}

/* ---------- عکس نمونه‌کار: تغییر اندازه + WebP ---------- */
function processPortfolio(file){
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 800 / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(b => {
        if (!b) return reject(new Error('فشرده‌سازی عکس ناموفق بود.'));
        resolve({ blob: b, dataUrl: canvas.toDataURL('image/webp', 0.85) });
      }, 'image/webp', 0.85);
    };
    img.onerror = () => reject(new Error('خواندن فایل عکس ناموفق بود.'));
    img.src = URL.createObjectURL(file);
  });
}

/* ---------- ذخیره / حذف ---------- */
async function savePage(){
  const slugErr = $('#slugError'); slugErr.classList.add('hidden');
  const d = collectForm();
  if (!d.nameFa) { toast('اسم فارسی لازم است.', true); $('#f_nameFa').focus(); return; }
  if (!d.phone) { toast('شمارهٔ موبایل معتبر وارد کنید (مثل 09390322192).', true); $('#f_phone').focus(); return; }
  const err = validateSlug(d.slug, editor.isNew);
  if (err) { slugErr.textContent = err; slugErr.classList.remove('hidden'); $('#f_slug').focus(); return; }
  d.slug = $('#f_slug').value.trim().toLowerCase();
  d.phoneDigits = d.phone.digits;

  const btn = $('#saveBtn'); btn.disabled = true; btn.textContent = 'در حال انتشار...';
  try {
    await loadTemplate();
    const slug = d.slug;
    // عکس
    if (editor.avatarBlob) {
      const ex = await getFileRaw(slug + '/avatar.webp');
      await putBinary(slug + '/avatar.webp', editor.avatarBlob, `Upload avatar for ${slug}`, ex ? ex.sha : undefined);
      d.hasAvatar = true;
    } else if (editor.avatarRemoved && !editor.isNew) {
      const ex = await getFileRaw(slug + '/avatar.webp');
      if (ex) await deleteFile(slug + '/avatar.webp', ex.sha, `Remove avatar for ${slug}`);
      d.hasAvatar = false;
    }
    // نمونه‌کارها
    const keptNums = d.portfolio.filter(p => p.src && /^portfolio-\d+\.webp$/.test(p.src)).map(p => parseInt(p.src.match(/(\d+)/)[1], 10));
    let nextPf = keptNums.length ? Math.max(...keptNums) + 1 : 1;
    const storagePortfolio = [];
    for (const p of d.portfolio) {
      if (p.blob) {
        const fname = 'portfolio-' + (nextPf++) + '.webp';
        await putBinary(slug + '/' + fname, p.blob, `Upload portfolio ${slug}`, undefined);
        storagePortfolio.push({ src: fname, caption: p.caption || '' });
      } else if (p.src) {
        storagePortfolio.push({ src: p.src, caption: p.caption || '' });
      }
    }
    for (const fname of editor.portfolioRemoved) {
      const ex = await getFileRaw(slug + '/' + fname);
      if (ex) await deleteFile(slug + '/' + fname, ex.sha, `Remove portfolio ${slug}`);
    }
    d.portfolio = storagePortfolio;
    // data.json
    const dataToSave = { ...d, phone: d.phone.digits };
    delete dataToSave.phoneDigits;
    if (!dataToSave.expiresAt) delete dataToSave.expiresAt;
    const exData = await getFile(slug + '/data.json');
    await putFile(slug + '/data.json', JSON.stringify(dataToSave, null, 2), `${editor.isNew ? 'Create' : 'Update'} page ${slug}`, exData ? exData.sha : undefined);
    // index.html
    const html = buildPageHTML(d, { avatarUrl: d.hasAvatar ? 'avatar.webp' : null });
    const exHtml = await getFile(slug + '/index.html');
    await putFile(slug + '/index.html', html, `${editor.isNew ? 'Create' : 'Update'} page ${slug}`, exHtml ? exHtml.sha : undefined);
    // contact.vcf
    const vcf = buildVCard(d);
    const exVcf = await getFile(slug + '/contact.vcf');
    await putFile(slug + '/contact.vcf', vcf, `${editor.isNew ? 'Create' : 'Update'} vCard ${slug}`, exVcf ? exVcf.sha : undefined);
    // pages.json
    upsertPageEntry(slug, d.nameFa);
    await savePagesJson();
    toast('منتشر شد: ' + pageUrl(slug));
    editor = null;
    showView('listView');
    renderList();
    window.open(pageUrl(slug), '_blank');
  } catch (e) {
    toast('خطا در انتشار: ' + e.message, true);
  } finally { btn.disabled = false; btn.textContent = 'ذخیره و انتشار'; }
}
let pendingDelete = null;
function askDelete(p){
  pendingDelete = p;
  $('#confirmText').textContent = `صفحهٔ «${p.name || p.slug}» (${p.slug}) و همهٔ فایل‌هایش حذف می‌شود. این کار برگشت‌پذیر نیست.`;
  $('#confirmModal').classList.remove('hidden');
}
async function doDelete(){
  const p = pendingDelete; if (!p) return;
  $('#confirmModal').classList.add('hidden');
  toast('در حال حذف...');
  try {
    const files = ['index.html', 'data.json', 'avatar.webp', 'contact.vcf'];
    try {
      const df = await getFile(p.slug + '/data.json');
      if (df) {
        const dd = JSON.parse(df.content);
        (dd.portfolio || []).forEach(it => { if (it.src) files.push(it.src); });
      }
    } catch (e) {}
    for (const f of files) {
      const ex = await getFile(p.slug + '/' + f);
      if (ex) await deleteFile(p.slug + '/' + f, ex.sha, `Delete ${p.slug}/${f}`);
    }
    pages = pages.filter(x => x.slug !== p.slug);
    await savePagesJson();
    renderList();
    toast('صفحه حذف شد');
  } catch (e) { toast('خطا در حذف: ' + e.message, true); }
  pendingDelete = null;
}

/* ---------- مودال‌ها ---------- */
function openQr(p){
  const url = pageUrl(p.slug);
  $('#qrTitle').textContent = 'QR کد — ' + (p.name || p.slug);
  $('#qrImg').src = 'https://api.qrserver.com/v1/create-qr-code/?size=200x200&margin=8&data=' + encodeURIComponent(url);
  $('#qrUrl').textContent = url;
  $('#qrModal').classList.remove('hidden');
}

/* ---------- رویدادها و شروع ---------- */
function bindEvents(){
  $('#connectBtn').onclick = connect;
  $('#logoutBtn').onclick = logout;
  $('#newPageBtn').onclick = openNew;
  $('#backBtn').onclick = () => { editor = null; showView('listView'); renderList(); };
  $('#saveBtn').onclick = savePage;
  $('#searchInput').oninput = renderList;
  $('#settingsBtn').onclick = () => {
    $('#s_owner').value = cfg.owner; $('#s_repo').value = cfg.repo; $('#s_branch').value = cfg.branch;
    $('#settingsModal').classList.remove('hidden');
  };
  $('#settingsClose').onclick = () => $('#settingsModal').classList.add('hidden');
  $('#settingsSave').onclick = () => {
    cfg.owner = $('#s_owner').value.trim() || cfg.owner;
    cfg.repo = $('#s_repo').value.trim() || cfg.repo;
    cfg.branch = $('#s_branch').value.trim() || 'main';
    localStorage.setItem(LS.owner, cfg.owner); localStorage.setItem(LS.repo, cfg.repo); localStorage.setItem(LS.branch, cfg.branch);
    updateRepoLabel(); $('#settingsModal').classList.add('hidden');
    toast('تنظیمات ذخیره شد');
    if (cfg.token) loadPages();
  };
  $('#qrClose').onclick = () => $('#qrModal').classList.add('hidden');
  $('#qrModal').onclick = e => { if (e.target.id === 'qrModal') $('#qrModal').classList.add('hidden'); };
  $('#confirmCancel').onclick = () => { pendingDelete = null; $('#confirmModal').classList.add('hidden'); };
  $('#confirmOk').onclick = doDelete;
  $('#addCustomBtn').onclick = () => { editor.customBtns.push({ title: '', url: '' }); renderCustomBtns(); };
  $('#createLicBtn').onclick = createLicense;
  $('#sweepBtn').onclick = sweepExpired;
  $('#importBtn').onclick = importCustomerCode;
  $('#copyLicKeyBtn').onclick = async () => { try { await navigator.clipboard.writeText($('#licResultKey').textContent); toast('کلید کپی شد'); } catch (e) {} };
  $('#addServiceBtn').onclick = () => { editor.services.push({ title: '', price: '', duration: '' }); renderServices(); };
  $('#addCourseBtn').onclick = () => { editor.courses.push({ title: '', price: '', desc: '' }); renderCourses(); };
  $('#addReviewBtn').onclick = () => { editor.reviews.push({ name: '', text: '' }); renderReviews(); };
  $('#f_portfolio').onchange = async e => {
    const files = Array.from(e.target.files || []);
    for (const file of files) {
      try {
        const { blob, dataUrl } = await processPortfolio(file);
        editor.portfolio.push({ src: '', caption: '', blob, dataUrl });
      } catch (err) { toast(err.message, true); }
    }
    renderPortfolio(); updatePreview();
    e.target.value = '';
  };
  $('#f_accent').oninput = e => { $('#accentHex').textContent = e.target.value; updatePreview(); };
  $('#f_bg').oninput = e => { $('#bgHex').textContent = e.target.value; updatePreview(); };
  $('#f_ink').oninput = e => { $('#inkHex').textContent = e.target.value; updatePreview(); };
  $$('input[name=theme]').forEach(r => r.addEventListener('change', () => {
    const preset = THEMES[r.value] || THEMES.light;
    $('#f_bg').value = preset.bg; $('#f_ink').value = preset.ink; $('#f_accent').value = preset.accent;
    $('#bgHex').textContent = preset.bg; $('#inkHex').textContent = preset.ink; $('#accentHex').textContent = preset.accent;
    updatePreview();
  }));
  $('#visShowAll').onclick = () => { VIS_ITEMS.forEach(it => { const el = $('#vis_' + it.key); if (el) el.checked = true; }); updatePreview(); };
  $('#visHideAll').onclick = () => { VIS_ITEMS.forEach(it => { const el = $('#vis_' + it.key); if (el) el.checked = false; }); updatePreview(); };
  $('#f_avatar').onchange = async e => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const { blob, dataUrl } = await processAvatar(file);
      editor.avatarBlob = blob; editor.avatarDataUrl = dataUrl;
      editor.hasAvatar = true; editor.avatarRemoved = false;
      setAvatarPreview(dataUrl);
      updatePreview();
      toast('عکس آماده شد (WebP، ۴۰۰×۴۰۰)');
    } catch (err) { toast(err.message, true); }
    e.target.value = '';
  };
  $('#removeAvatarBtn').onclick = () => {
    editor.avatarBlob = null; editor.avatarDataUrl = null;
    editor.hasAvatar = false; editor.avatarRemoved = true;
    setAvatarPreview(null); updatePreview();
  };
  $('#pageForm').addEventListener('input', updatePreview);
  $('#pageForm').addEventListener('change', updatePreview);
  $('#pageForm').addEventListener('submit', e => e.preventDefault());
}
async function init(){
  bindEvents();
  updateRepoLabel();
  $('#ownerInput').value = cfg.owner; $('#repoInput').value = cfg.repo; $('#branchInput').value = cfg.branch;
  if (cfg.token) {
    $('#tokenInput').value = cfg.token;
    try {
      await gh('GET', `/repos/${cfg.owner}/${cfg.repo}`);
      updateRepoLabel(); showView('listView'); await loadPages(); await loadLicenses();
    } catch (e) { showView('loginView'); }
  } else showView('loginView');
}
document.addEventListener('DOMContentLoaded', init);
