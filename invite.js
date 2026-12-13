const params = new URLSearchParams(location.search);
const get = (key, fallback) => (params.get(key) || fallback).trim();
const setText = (id, value) => { const el = document.getElementById(id); if (el) el.textContent = value; };
const first = get('first', 'Абзал');
const second = get('second', 'Аружан');
const dateValue = get('date', '2027-04-18');
const date = new Date(`${dateValue}T00:00:00`);
const safeDate = Number.isNaN(date.getTime()) ? new Date('2027-04-18T00:00:00') : date;
const dateLabel = new Intl.DateTimeFormat('kk-KZ', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(safeDate).split('.').map(part => part.trim()).join(' · ');
setText('partner-one', first); setText('partner-two', second); setText('cover-date', dateLabel);
setText('date-title', `${new Intl.DateTimeFormat('kk-KZ', { month: 'long' }).format(safeDate)} ${safeDate.getDate()}, ${safeDate.getFullYear()}`);
setText('event-time', get('time', '18:00'));
setText('venue-name', get('venue', 'SAMIR 2 мейрамханасы'));
setText('venue-address', get('address', 'Алматы қаласы, Ақжар ықшам ауданы'));
setText('closing-names', get('hosts', 'Нұрбике & отбасы'));
const calendarLabels = ['ДС', 'СС', 'СР', 'БС', 'ЖМ', 'СБ', 'ЖС'];
const calendarNode = document.getElementById('calendar');
calendarLabels.forEach(label => { const day = document.createElement('span'); day.textContent = label; calendarNode.append(day); });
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
document.getElementById('map-link').href = `https://2gis.kz/almaty/search/${encodeURIComponent(get('address', 'SAMIR 2 мейрамханасы Алматы'))}`;
document.title = `${first} & ${second} — тойға шақыру`;
const calendarStart = new Date(safeDate);
const [eventHour, eventMinute] = get('time', '18:00').split(':').map(Number);
calendarStart.setHours(Number.isFinite(eventHour) ? eventHour : 18, Number.isFinite(eventMinute) ? eventMinute : 0, 0, 0);
const calendarEnd = new Date(calendarStart.getTime() + 5 * 60 * 60 * 1000);
const toICS = d => d.toISOString().replaceAll('-', '').replaceAll(':', '').replace(/\.\d{3}Z$/, 'Z');
const calendar = `BEGIN:VCALENDAR\nVERSION:2.0\nBEGIN:VEVENT\nDTSTART:${toICS(calendarStart)}\nDTEND:${toICS(calendarEnd)}\nSUMMARY:${first} & ${second} — Той\nLOCATION:${get('venue', 'SAMIR 2')}, ${get('address', 'Алматы')}\nEND:VEVENT\nEND:VCALENDAR`;
document.getElementById('calendar-link').href = `data:text/calendar;charset=utf-8,${encodeURIComponent(calendar)}`;
function tick() {
  const diff = Math.max(0, calendarStart.getTime() - Date.now());
  const values = [Math.floor(diff / 86400000), Math.floor(diff / 3600000) % 24, Math.floor(diff / 60000) % 60, Math.floor(diff / 1000) % 60];
  ['days', 'hours', 'minutes', 'seconds'].forEach((id, i) => setText(id, String(values[i]).padStart(i ? 2 : 3, '0')));
}
tick(); setInterval(tick, 1000);
const storageKey = `shaqyru:${location.pathname}${location.search}`;
const saved = JSON.parse(localStorage.getItem(storageKey) || '{"wishes":[]}');
function renderWishes() {
  const list = document.getElementById('wishes-list'); list.replaceChildren();
  (saved.wishes || []).forEach(wish => { const quote = document.createElement('blockquote'); quote.append(document.createTextNode(wish.message)); const cite = document.createElement('cite'); cite.textContent = wish.name; quote.append(cite); list.append(quote); });
}
renderWishes();
document.getElementById('rsvp-form').addEventListener('submit', event => {
  event.preventDefault(); const data = new FormData(event.currentTarget);
  saved.rsvp = { guest: data.get('guest'), attendance: data.get('attendance') }; localStorage.setItem(storageKey, JSON.stringify(saved));
  setText('rsvp-status', 'Рақмет! Жауабыңыз осы құрылғыда сақталды.'); event.currentTarget.reset();
});
const dialog = document.getElementById('wish-dialog');
document.getElementById('wish-open').addEventListener('click', () => dialog.showModal());
dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
document.getElementById('wish-form').addEventListener('submit', event => {
  event.preventDefault(); const data = new FormData(event.currentTarget);
  saved.wishes = [...(saved.wishes || []), { name: data.get('name'), message: data.get('message') }]; localStorage.setItem(storageKey, JSON.stringify(saved));
  renderWishes(); setText('wish-status', 'Тілегіңіз сақталды!'); event.currentTarget.reset(); setTimeout(() => dialog.close(), 700);
});
document.getElementById('sound-toggle').addEventListener('click', event => {
  const button = event.currentTarget; const isOn = button.getAttribute('aria-pressed') === 'true';
  button.setAttribute('aria-pressed', String(!isOn)); button.querySelector('span').textContent = isOn ? 'Әуен қосу' : 'Әуен өшіру';
});
