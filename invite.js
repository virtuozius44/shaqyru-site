const params = new URLSearchParams(location.search);
const get = (key, fallback) => (params.get(key) || fallback).trim();
const setText = (id, value) => { const el = document.getElementById(id); if (el) el.textContent = value; };
const currentLanguage = () => localStorage.getItem('shaqyru-language') || 'kk';
const locale = () => currentLanguage() === 'ru' ? 'ru-RU' : 'kk-KZ';
let first = get('first', 'Абзал'), second = get('second', 'Аружан');
let safeDate = new Date(`${get('date', '2027-04-18')}T00:00:00`);
if (Number.isNaN(safeDate.getTime())) safeDate = new Date('2027-04-18T00:00:00');
let eventTime = get('time', '18:00'), venue = get('venue', 'SAMIR 2 мейрамханасы');
let address = get('address', 'Алматы қаласы, Ақжар ықшам ауданы'), hosts = get('hosts', 'Нұрбике & отбасы');
let activeEventId = null, remoteEventMissing = false, cloudClient = null;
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
  setText('cover-date', new Intl.DateTimeFormat(locale(), { day: '2-digit', month: '2-digit', year: 'numeric' }).format(safeDate).split('.').map((part) => part.trim()).join(' · '));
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

async function loadCloudEvent() {
  const slug = params.get('event'), config = window.SHAQYRU_SUPABASE;
  if (!slug || !config?.url || !config?.publishableKey || !window.supabase?.createClient) return;
  cloudClient = window.supabase.createClient(config.url, config.publishableKey);
  const { data, error } = await cloudClient.from('events').select('id,slug,first_name,second_name,event_date,event_time,venue,address,hosts,template').eq('slug', slug).maybeSingle();
  if (error || !data) {
    remoteEventMissing = true; rsvpForm.querySelectorAll('input,textarea,button').forEach((element) => { element.disabled = true; });
    setText('rsvp-status', currentLanguage() === 'ru' ? 'Ссылка приглашения недействительна или её срок истёк.' : 'Шақыру сілтемесі жарамсыз немесе мерзімі аяқталған.'); return;
  }
  activeEventId = data.id; first = data.first_name; second = data.second_name; safeDate = new Date(`${data.event_date}T00:00:00`);
  eventTime = String(data.event_time).slice(0, 5); venue = data.venue; address = data.address; hosts = data.hosts || '';
  document.body.dataset.template = data.template || 'rose'; refreshEventDetails(); tick();
  document.querySelector('.wishes-section').classList.add('cloud-invitation');
  await refreshGuestbook();
}
loadCloudEvent();

document.addEventListener('shaqyru:language', () => { refreshEventDetails(); refreshGuestbook(); });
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
document.getElementById('sound-toggle').addEventListener('click', (event) => {
  const button = event.currentTarget, isOn = button.getAttribute('aria-pressed') === 'true'; button.setAttribute('aria-pressed', String(!isOn));
  button.querySelector('span').textContent = currentLanguage() === 'ru' ? (isOn ? 'Включить музыку' : 'Выключить музыку') : (isOn ? 'Әуен қосу' : 'Әуен өшіру');
});
