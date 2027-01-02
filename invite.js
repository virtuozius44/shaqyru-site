const params = new URLSearchParams(location.search);
if (!params.has('event')) document.body.dataset.template = ['rose', 'sage', 'blue', 'shanyrak'].includes(params.get('template')) ? params.get('template') : 'rose';
const get = (key, fallback) => (params.get(key) || fallback).trim();
const setText = (id, value) => { const el = document.getElementById(id); if (el) el.textContent = value; };
const currentLanguage = () => sessionStorage.getItem('shaqyru-language') || 'kk';
const locale = () => currentLanguage() === 'ru' ? 'ru-RU' : 'kk-KZ';
let first = get('first', 'Абзал'), second = get('second', 'Аружан');
let safeDate = new Date(`${get('date', '2027-04-18')}T00:00:00`);
if (Number.isNaN(safeDate.getTime())) safeDate = new Date('2027-04-18T00:00:00');
let eventTime = get('time', '18:00'), venue = get('venue', 'SAMIR 2 мейрамханасы');
let address = get('address', 'Алматы қаласы, Ақжар ықшам ауданы'), hosts = get('hosts', 'Нұрбике & отбасы');
let activeEventId = null, remoteEventMissing = false, cloudClient = null;
const mediaUrls = [];
const audioNode = document.getElementById('event-audio');
const soundButton = document.getElementById('sound-toggle');
let soundRequested = true, soundStarting = false;
const calendarNode = document.getElementById('calendar');
const rsvpForm = document.getElementById('rsvp-form');

function renderCalendar() {
  calendarNode.replaceChildren();
  const labels = currentLanguage() === 'ru' ? ['ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ', 'ВС'] : ['ДС', 'СС', 'СР', 'БС', 'ЖМ', 'СБ', 'ЖС'];
  labels.forEach((label) => { const day = document.createElement('span'); day.textContent = label; calendarNode.append(day); });
  const monthStart = new Date(safeDate.getFullYear(), safeDate.getMonth(), 1);
  const offset = (monthStart.getDay() + 6) % 7;
  const daysInMonth = new Date(safeDate.getFullYear(), safeDate.getMonth() + 1, 0).getDate();
  for (let blank = 0; blank < offset; blank++) calendarNode.append(document.createElement('i'));
  for (let dayNumber = 1; dayNumber <= daysInMonth; dayNumber++) {
    const day = document.createElement('b'); day.textContent = String(dayNumber);
    if (dayNumber === safeDate.getDate()) day.className = 'selected';
    calendarNode.append(day);
  }
  while ((calendarNode.children.length - 7) % 7) calendarNode.append(document.createElement('i'));
}

function refreshEventDetails() {
  setText('partner-one', first); setText('partner-two', second);
  const day = String(safeDate.getDate()).padStart(2, '0');
  const month = String(safeDate.getMonth() + 1).padStart(2, '0');
  setText('cover-date', `${day}-${month}-${safeDate.getFullYear()}`);
  const kazakhMonths = ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'];
  const russianDate = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).format(safeDate);
  const kazakhDate = `${safeDate.getDate()} ${kazakhMonths[safeDate.getMonth()]} ${safeDate.getFullYear()}`;
  setText('date-title', currentLanguage() === 'ru' ? russianDate : kazakhDate);
  setText('event-time', eventTime); setText('venue-name', venue); setText('venue-address', address); setText('closing-names', hosts);
  document.getElementById('map-link').href = `https://2gis.kz/almaty/search/${encodeURIComponent(address || `${venue} Алматы`)}`;
  document.title = `${first} & ${second} — ${currentLanguage() === 'ru' ? 'приглашение на свадьбу' : 'тойға шақыру'}`;
  renderCalendar(); updateCalendarFile();
}

function getCalendarStart() {
  const start = new Date(safeDate); const [hour, minute] = eventTime.split(':').map(Number);
  start.setHours(Number.isFinite(hour) ? hour : 18, Number.isFinite(minute) ? minute : 0, 0, 0); return start;
}
const toICS = (date) => date.toISOString().replaceAll('-', '').replaceAll(':', '').replace(/\.\d{3}Z$/, 'Z');
function updateCalendarFile() {
  const start = getCalendarStart(), end = new Date(start.getTime() + 5 * 60 * 60 * 1000);
  const calendar = `BEGIN:VCALENDAR\nVERSION:2.0\nBEGIN:VEVENT\nDTSTART:${toICS(start)}\nDTEND:${toICS(end)}\nSUMMARY:${first} & ${second} — ${currentLanguage() === 'ru' ? 'Свадьба' : 'Той'}\nLOCATION:${venue}, ${address}\nEND:VEVENT\nEND:VCALENDAR`;
  document.getElementById('calendar-link').href = `data:text/calendar;charset=utf-8,${encodeURIComponent(calendar)}`;
}
refreshEventDetails();
let calendarStart = getCalendarStart();
function tick() {
  calendarStart = getCalendarStart();
  const diff = Math.max(0, calendarStart.getTime() - Date.now());
  const values = [Math.floor(diff / 86400000), Math.floor(diff / 3600000) % 24, Math.floor(diff / 60000) % 60, Math.floor(diff / 1000) % 60];
  ['days', 'hours', 'minutes', 'seconds'].forEach((id, index) => setText(id, String(values[index]).padStart(index ? 2 : 3, '0')));
}
tick(); setInterval(tick, 1000);

const storageKey = `shaqyru:${location.pathname}${location.search}`;
let saved = { wishes: [] };
try { saved = JSON.parse(localStorage.getItem(storageKey) || '{"wishes":[]}'); } catch { saved = { wishes: [] }; }
function renderWishes() {
  const list = document.getElementById('wishes-list'); list.replaceChildren();
  (saved.wishes || []).forEach((wish) => { const quote = document.createElement('blockquote'); quote.append(document.createTextNode(wish.message)); const cite = document.createElement('cite'); cite.textContent = wish.name; quote.append(cite); list.append(quote); });
}
renderWishes();

function renderGuestbook(rows = []) {
  const guestList = document.getElementById('guest-list'); guestList.replaceChildren();
  const attending = rows.filter((row) => row.attendance === 'yes' || row.attendance === 'with_partner');
  const notAttending = rows.filter((row) => row.attendance === 'no');
  const groups = [
    [currentLanguage() === 'ru' ? 'Придут' : 'Келеді', attending],
    [currentLanguage() === 'ru' ? 'Не смогут прийти' : 'Келе алмайды', notAttending]
  ];
  groups.forEach(([label, guests]) => {
    const group = document.createElement('section'); group.className = 'guest-group';
    const heading = document.createElement('h3'); heading.textContent = `${label} · ${guests.length}`; group.append(heading);
    if (!guests.length) { const empty = document.createElement('p'); empty.className = 'guest-empty'; empty.textContent = currentLanguage() === 'ru' ? 'Пока нет ответов' : 'Әзірге жауап жоқ'; group.append(empty); }
    guests.forEach((guest) => {
      const item = document.createElement('p'); item.className = 'guest-item';
      item.append(document.createTextNode(guest.guest_name));
      if (guest.attendance === 'with_partner') { const detail = document.createElement('small'); detail.textContent = currentLanguage() === 'ru' ? 'с супругом/супругой' : 'жұбайымен бірге'; item.append(detail); }
      group.append(item);
    });
    guestList.append(group);
  });
  const wishes = rows.filter((row) => row.wish?.trim()).map((row) => ({ name: row.guest_name, message: row.wish }));
  const list = document.getElementById('wishes-list'); list.replaceChildren();
  wishes.forEach((wish) => { const quote = document.createElement('blockquote'); quote.append(document.createTextNode(wish.message)); const cite = document.createElement('cite'); cite.textContent = wish.name; quote.append(cite); list.append(quote); });
  if (!wishes.length) { const empty = document.createElement('p'); empty.className = 'guest-empty'; empty.textContent = currentLanguage() === 'ru' ? 'Пожеланий пока нет.' : 'Әзірге тілек жоқ.'; list.append(empty); }
}

async function refreshGuestbook() {
  if (!cloudClient || !params.get('event')) return;
  const { data, error } = await cloudClient.rpc('get_public_guestbook', { p_event_slug: params.get('event') });
  if (!error) renderGuestbook(data || []);
}

function showLoadError() {
  remoteEventMissing = true;
  setText('event-load-status', currentLanguage() === 'ru'
    ? 'Не удалось открыть приглашение. Проверьте ссылку и попробуйте ещё раз.'
    : 'Шақыруды ашу мүмкін болмады. Сілтемені тексеріп, қайта көріңіз.');
}

async function loadCloudEvent() {
  const slug = params.get('event'), config = window.SHAQYRU_SUPABASE;
  if (!params.has('event')) return;
  if (!slug || !config?.url || !config?.publishableKey || !window.supabase?.createClient) {
    showLoadError(); return;
  }
  let data;
  try {
    cloudClient = window.supabase.createClient(config.url, config.publishableKey);
    const result = await cloudClient.from('events').select('*').eq('slug', slug).eq('published', true).gt('expires_at', new Date().toISOString()).maybeSingle();
    if (result.error || !result.data) { showLoadError(); return; }
    data = result.data;
  } catch {
    showLoadError(); return;
  }
  activeEventId = data.id; first = data.first_name; second = data.second_name; safeDate = new Date(`${data.event_date}T00:00:00`);
  eventTime = String(data.event_time).slice(0, 5); venue = data.venue; address = data.address; hosts = data.hosts || '';
  document.body.dataset.template = data.template || 'rose'; refreshEventDetails(); tick();
  document.querySelector('.wishes-section').classList.add('cloud-invitation');
  const envelopeStyle = data.envelope_style || (data.envelope_intro ? 'auto' : 'none');
  if (envelopeStyle !== 'none') {
    if (envelopeStyle === 'custom' || envelopeStyle === 'auto') await loadEnvelopeArt(data.id);
    setupEnvelope(envelopeStyle === 'auto' ? undefined : envelopeStyle);
  }
  document.documentElement.classList.remove('loading-event');
  loadEventMedia(data.id);
  setInterval(checkEventAccess, 60000);
  await refreshGuestbook();
}

async function loadEventMedia(eventId) {
  try {
    const { data, error } = await cloudClient.from('event_assets').select('slot,object_path,file_name').eq('event_id', eventId).order('created_at');
    if (error || !data) return;
    const music = data.find((asset) => asset.slot === 'music');
    if (music) prepareMusic(music.object_path);
    for (const asset of data) {
      if (asset.slot === 'music' || asset.slot === 'envelope') continue;
      const { data: blob } = await cloudClient.storage.from('invitation-media').download(asset.object_path);
      if (!blob || remoteEventMissing) continue;
      const url = URL.createObjectURL(blob); mediaUrls.push(url);
      if (asset.slot === 'cover' || asset.slot === 'decor') {
        const image = document.getElementById(asset.slot === 'cover' ? 'cover-photo' : 'event-decor');
        image.src = url; image.hidden = false;
      } else if (asset.slot === 'background') {
        document.body.style.setProperty('--event-background', `url("${url}")`);
        document.body.classList.add('has-event-background');
      } else if (asset.slot === 'gallery') {
        const image = document.createElement('img'); image.src = url; image.alt = asset.file_name; image.loading = 'lazy';
        document.getElementById('gallery-images').append(image);
        document.getElementById('event-gallery').hidden = false;
      }
    }
  } catch { /* Media is optional. The invitation remains available. */ }
}

async function loadEnvelopeArt(eventId) {
  try {
    const { data } = await cloudClient.from('event_assets').select('object_path')
      .eq('event_id', eventId).eq('slot', 'envelope').maybeSingle();
    if (!data) return;
    const { data: blob } = await cloudClient.storage.from('invitation-media').download(data.object_path);
    if (!blob) return;
    const url = URL.createObjectURL(blob); mediaUrls.push(url);
    document.documentElement.style.setProperty('--custom-envelope', `url("${url}")`);
    document.documentElement.classList.add('custom-envelope');
  } catch { /* Use the bundled envelope artwork. */ }
}

async function prepareMusic(path) {
  try {
    const { data: blob, error } = await cloudClient.storage.from('invitation-media').download(path);
    if (error || !blob || remoteEventMissing) return;
    const url = URL.createObjectURL(blob); mediaUrls.push(url); audioNode.src = url;
    soundButton.hidden = false; updateSoundButton();
    await tryPlayMusic();
  } catch { /* The button remains available if autoplay is blocked. */ }
}

async function tryPlayMusic() {
  if (document.hidden || !soundRequested || soundStarting || !audioNode.getAttribute('src') || remoteEventMissing || !audioNode.paused) return;
  soundStarting = true;
  try {
    await audioNode.play();
    if (document.hidden || !soundRequested || remoteEventMissing) audioNode.pause();
  } catch { /* Browsers may require a user gesture. */ }
  finally { soundStarting = false; updateSoundButton(); }
}

async function checkEventAccess() {
  if (!cloudClient || !activeEventId || remoteEventMissing || document.hidden) return;
  try {
    const { data, error } = await cloudClient.from('events').select('id').eq('id', activeEventId)
      .eq('published', true).gt('expires_at', new Date().toISOString()).maybeSingle();
    if (error) return;
    if (data) { await refreshGuestbook(); return; }
    audioNode.pause(); audioNode.removeAttribute('src');
    mediaUrls.forEach((url) => URL.revokeObjectURL(url)); mediaUrls.length = 0;
    document.getElementById('sound-toggle').hidden = true;
    document.documentElement.classList.add('loading-event'); showLoadError();
  } catch { /* Retry when the connection returns. */ }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    audioNode.pause();
    return;
  }
  checkEventAccess();
  if (soundRequested) tryPlayMusic();
});
window.addEventListener('pagehide', () => { audioNode.pause(); });
window.addEventListener('pageshow', (event) => {
  if (event.persisted && soundRequested) tryPlayMusic();
});
loadCloudEvent();
if (!params.has('event')) {
  const style = params.get('envelope');
  if (style === 'flower' || style === 'classic') setupEnvelope(style);
  else if (params.get('intro') === '1' && style !== 'none') setupEnvelope();
}

document.addEventListener('shaqyru:language', () => {
  if (remoteEventMissing) showLoadError();
  refreshEventDetails(); refreshGuestbook(); updateSoundButton();
});
rsvpForm.addEventListener('submit', async (event) => {
  event.preventDefault(); const form = event.currentTarget, data = new FormData(form);
  if (remoteEventMissing) return;
  const attendance = data.get('attendance'), wish = String(data.get('wish') || '').trim();
  if (activeEventId) {
    const { error } = await cloudClient.from('rsvps').insert({ event_id: activeEventId, guest_name: String(data.get('guest')).trim(), attendance, wish });
    if (error) { setText('rsvp-status', currentLanguage() === 'ru' ? 'Не удалось сохранить ответ. Попробуйте ещё раз.' : 'Жауап сақталмады. Қайта көріңіз.'); return; }
    setText('rsvp-status', currentLanguage() === 'ru' ? 'Спасибо! Ваш ответ сохранён.' : 'Рақмет! Жауабыңыз сақталды.'); form.reset(); await refreshGuestbook(); return;
  }
  saved.rsvp = { guest: data.get('guest'), attendance, wish }; localStorage.setItem(storageKey, JSON.stringify(saved));
  setText('rsvp-status', currentLanguage() === 'ru' ? 'Спасибо! Ответ сохранён на этом устройстве.' : 'Рақмет! Жауабыңыз осы құрылғыда сақталды.'); form.reset();
});

const dialog = document.getElementById('wish-dialog');
document.getElementById('wish-open').addEventListener('click', () => dialog.showModal());
dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
document.getElementById('wish-form').addEventListener('submit', async (event) => {
  event.preventDefault(); const data = new FormData(event.currentTarget);
  if (activeEventId) {
    const { error } = await cloudClient.from('rsvps').insert({ event_id: activeEventId, guest_name: String(data.get('name')).trim(), attendance: 'pending', wish: String(data.get('message')).trim() });
    if (error) { setText('wish-status', currentLanguage() === 'ru' ? 'Не удалось сохранить пожелание. Попробуйте ещё раз.' : 'Тілекті сақтау мүмкін болмады. Қайта көріңіз.'); return; }
    setText('wish-status', currentLanguage() === 'ru' ? 'Спасибо! Пожелание отправлено.' : 'Рақмет! Тілегіңіз жіберілді.'); event.currentTarget.reset(); await refreshGuestbook(); setTimeout(() => dialog.close(), 700); return;
  }
  saved.wishes = [...(saved.wishes || []), { name: data.get('name'), message: data.get('message') }]; localStorage.setItem(storageKey, JSON.stringify(saved));
  renderWishes(); setText('wish-status', currentLanguage() === 'ru' ? 'Пожелание сохранено!' : 'Тілегіңіз сақталды!'); event.currentTarget.reset(); setTimeout(() => dialog.close(), 700);
});
soundButton.addEventListener('click', async () => {
  if (remoteEventMissing) return;
  if (!audioNode.paused) { soundRequested = false; audioNode.pause(); return; }
  soundRequested = true; await tryPlayMusic();
});
function updateSoundButton() {
  const playing = !audioNode.paused;
  const label = currentLanguage() === 'ru'
    ? (playing ? 'Выключить музыку' : 'Включить музыку') : (playing ? 'Әуен өшіру' : 'Әуен қосу');
  soundButton.setAttribute('aria-pressed', String(playing));
  soundButton.setAttribute('aria-label', label); soundButton.title = label;
}
// Retry after a gesture on browsers that block audible autoplay.
function retryMusicOnGesture(event) {
  if (event.target instanceof Element && event.target.closest('#sound-toggle')) return;
  if (event.type === 'keydown' && (event.ctrlKey || event.metaKey || event.altKey)) return;
  if (soundRequested && audioNode.paused) tryPlayMusic();
}
document.addEventListener('click', retryMusicOnGesture, true);
document.addEventListener('keydown', retryMusicOnGesture, true);
audioNode.addEventListener('play', updateSoundButton);
audioNode.addEventListener('pause', updateSoundButton);
