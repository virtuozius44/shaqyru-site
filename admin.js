(() => {
  const $ = (id) => document.getElementById(id);
  const setup = $('setup-notice'), loginPanel = $('login-panel'), passwordPanel = $('password-reset-panel'), denied = $('denied-panel'), dashboard = $('dashboard');
  const config = window.SHAQYRU_SUPABASE || {};
  let client, events = [], selectedEvent = null, rsvps = [];
  const t = (kk, ru) => (localStorage.getItem('shaqyru-language') || 'kk') === 'ru' ? ru : kk;
  const showNotice = (message, error = false) => { const el = $('admin-notice'); el.textContent = message; el.hidden = false; el.classList.toggle('error', error); };
  const hidePanels = () => { setup.hidden = true; loginPanel.hidden = true; passwordPanel.hidden = true; denied.hidden = true; dashboard.hidden = true; };
  const escapeCsv = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;

  if (!config.url || !config.publishableKey || !window.supabase?.createClient) { hidePanels(); setup.hidden = false; return; }
  client = window.supabase.createClient(config.url, config.publishableKey);

  async function openDashboard(user) {
    const { data, error } = await client.from('admin_members').select('user_id').eq('user_id', user.id).maybeSingle();
    if (error || !data) {
      await client.auth.signOut(); hidePanels(); denied.hidden = false;
      return;
    }
    hidePanels(); dashboard.hidden = false; $('logout-button').hidden = false; $('admin-email').textContent = user.email || '';
    await refreshEvents();
  }

  async function start() {
    if (new URLSearchParams(location.search).get('recovery') === '1' || new URLSearchParams(location.hash.slice(1)).get('type') === 'recovery') { hidePanels(); passwordPanel.hidden = false; return; }
    const { data: { session } } = await client.auth.getSession();
    if (session?.user) await openDashboard(session.user);
    else { hidePanels(); loginPanel.hidden = false; }
  }

  async function refreshEvents() {
    $('events-list').replaceChildren();
    const { data, error } = await client.from('events').select('*').order('created_at', { ascending: false });
    if (error) { showNotice(error.message, true); return; }
    events = data || [];
    if (!events.length) {
      const empty = document.createElement('p'); empty.className = 'empty-cell'; empty.textContent = t('Әзірге шақыру жоқ.', 'Пока приглашений нет.'); $('events-list').append(empty);
    }
    events.forEach(renderEvent);
    if (selectedEvent) {
      selectedEvent = events.find((event) => event.id === selectedEvent.id) || null;
      if (selectedEvent) await loadRsvps(selectedEvent);
    }
  }

  function renderEvent(event) {
    const item = document.createElement('article'); item.className = `event-item${selectedEvent?.id === event.id ? ' selected' : ''}`;
    const pick = document.createElement('button'); pick.type = 'button'; pick.className = 'event-pick';
    const title = document.createElement('strong'); title.textContent = `${event.first_name} & ${event.second_name}`;
    const subtitle = document.createElement('small'); subtitle.textContent = `${event.event_date} · ${event.slug}`;
    const pill = document.createElement('span'); pill.className = `status-pill${event.published ? '' : ' off'}`; pill.textContent = event.published ? t('Жарияланған', 'Опубликовано') : t('Жоба', 'Черновик');
    pick.append(title, subtitle, pill); pick.addEventListener('click', () => loadRsvps(event));
    const actions = document.createElement('div'); actions.className = 'event-actions';
    const edit = document.createElement('button'); edit.type = 'button'; edit.textContent = t('Өңдеу', 'Изменить'); edit.addEventListener('click', () => fillEditor(event));
    const link = document.createElement('button'); link.type = 'button'; link.textContent = t('Сілтеме', 'Ссылка'); link.addEventListener('click', () => openInvitation(event));
    const copy = document.createElement('button'); copy.type = 'button'; copy.textContent = t('Көшіру', 'Копировать'); copy.addEventListener('click', async () => {
      const url = new URL('invite.html', location.href); url.searchParams.set('event', event.slug);
      try { await navigator.clipboard.writeText(url.href); showNotice(t('Шақыру сілтемесі көшірілді.', 'Ссылка приглашения скопирована.')); }
      catch { showNotice(t('Сілтемені көшіру мүмкін болмады.', 'Не удалось скопировать ссылку.'), true); }
    });
    const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = t('Жою', 'Удалить'); remove.addEventListener('click', () => deleteEvent(event));
    actions.append(edit, copy, link, remove); item.append(pick, actions); $('events-list').append(item);
  }

  async function loadRsvps(event) {
    selectedEvent = event; $('events-list').replaceChildren(); events.forEach(renderEvent); $('rsvp-heading').textContent = `${event.first_name} & ${event.second_name}`;
    const { data, error } = await client.from('rsvps').select('guest_name,attendance,wish,created_at').eq('event_id', event.id).order('created_at', { ascending: false });
    if (error) { showNotice(error.message, true); return; }
    rsvps = data || []; $('export-rsvps').disabled = false;
    const yes = rsvps.filter((row) => row.attendance === 'yes' || row.attendance === 'with_partner').length;
    const no = rsvps.filter((row) => row.attendance === 'no').length;
    $('rsvp-stats').replaceChildren();
    [[t('Барлығы', 'Всего'), rsvps.length], [t('Келеді', 'Придут'), yes], [t('Келмейді', 'Не придут'), no]].forEach(([label, count]) => {
      const chip = document.createElement('span'); chip.className = 'stat-chip'; const b = document.createElement('b'); b.textContent = count; chip.append(b, document.createTextNode(label)); $('rsvp-stats').append(chip);
    });
    const body = $('rsvp-rows'); body.replaceChildren();
    if (!rsvps.length) { const row = document.createElement('tr'); const cell = document.createElement('td'); cell.colSpan = 4; cell.className = 'empty-cell'; cell.textContent = t('Жауаптар әлі жоқ.', 'Ответов пока нет.'); row.append(cell); body.append(row); return; }
    const statuses = { yes: t('Келеді', 'Придёт'), with_partner: t('Жұбайымен келеді', 'Придёт с супругом/супругой'), no: t('Келе алмайды', 'Не сможет прийти'), pending: t('Тек тілек қалдырды', 'Оставил(а) только пожелание') };
    rsvps.forEach((guest) => {
      const row = document.createElement('tr');
      [guest.guest_name, statuses[guest.attendance] || guest.attendance, guest.wish || '—', new Date(guest.created_at).toLocaleString((localStorage.getItem('shaqyru-language') || 'kk') === 'ru' ? 'ru-RU' : 'kk-KZ')].forEach((value) => { const cell = document.createElement('td'); cell.textContent = value; row.append(cell); });
      body.append(row);
    });
  }

  function openInvitation(event) {
    const url = new URL('invite.html', location.href); url.searchParams.set('event', event.slug); window.open(url.href, '_blank', 'noopener');
  }

  function fillEditor(event) {
    const form = $('event-form'); form.elements.id.value = event?.id || '';
    for (const key of ['slug', 'first_name', 'second_name', 'event_date', 'event_time', 'venue', 'address', 'hosts', 'template']) form.elements[key].value = event?.[key] || '';
    form.elements.expires_at.value = event?.expires_at?.slice(0, 10) || new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10);
    form.elements.published.checked = Boolean(event?.published);
    $('editor-eyebrow').textContent = event ? t('ШАҚЫРУДЫ ӨҢДЕУ', 'РЕДАКТИРОВАТЬ ПРИГЛАШЕНИЕ') : t('ЖАҢА ЖАЗБА', 'НОВОЕ ПРИГЛАШЕНИЕ');
    $('event-status').textContent = '';
    if (!event) form.elements.event_date.value = '';
    $('editor-title')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function deleteEvent(event) {
    if (!confirm(t(`«${event.first_name} & ${event.second_name}» шақыруын және барлық RSVP жауаптарын жоясыз ба?`, `Удалить приглашение «${event.first_name} & ${event.second_name}» и все RSVP?`))) return;
    const { error } = await client.from('events').delete().eq('id', event.id);
    if (error) { showNotice(error.message, true); return; }
    if (selectedEvent?.id === event.id) { selectedEvent = null; $('rsvp-heading').textContent = t('Шақыруды таңдаңыз', 'Выберите приглашение'); $('rsvp-rows').replaceChildren(); $('rsvp-stats').replaceChildren(); $('export-rsvps').disabled = true; }
    showNotice(t('Шақыру жойылды.', 'Приглашение удалено.')); await refreshEvents();
  }

  $('login-form').addEventListener('submit', async (event) => {
    event.preventDefault(); const data = new FormData(event.currentTarget); $('login-status').textContent = t('Кіру...', 'Входим...');
    const { data: result, error } = await client.auth.signInWithPassword({ email: data.get('email'), password: data.get('password') });
    if (error) { $('login-status').textContent = t('Кіру сәтсіз. Деректерді тексеріңіз.', 'Не удалось войти. Проверьте данные.'); return; }
    await openDashboard(result.user);
  });
  $('reset-password-button').addEventListener('click', async () => {
    const email = $('login-form').elements.email.value.trim();
    if (!email) { $('login-status').textContent = t('Алдымен электрондық поштаңызды енгізіңіз.', 'Сначала введите электронную почту.'); $('login-form').elements.email.focus(); return; }
    $('login-status').textContent = t('Сілтеме жіберілуде...', 'Отправляем ссылку...');
    const redirectTo = new URL('admin.html', location.href).href;
    const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo });
    $('login-status').textContent = error ? t('Хатты жіберу мүмкін болмады. Поштаны тексеріңіз.', 'Не удалось отправить письмо. Проверьте адрес.') : t('Пароль орнату сілтемесі поштаңызға жіберілді.', 'Ссылка для установки пароля отправлена на почту.');
  });
  $('password-reset-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget, password = form.elements.password.value;
    const status = $('password-reset-status');
    if (password !== form.elements['password-confirm'].value) { status.textContent = t('Құпиясөздер сәйкес емес.', 'Пароли не совпадают.'); return; }
    status.textContent = t('Сақталуда...', 'Сохраняем...');
    const { data, error } = await client.auth.updateUser({ password });
    if (error) { status.textContent = error.message; return; }
    history.replaceState(null, '', new URL('admin.html', location.href).href);
    form.reset();
    await openDashboard(data.user);
  });
  $('event-form').addEventListener('submit', async (event) => {
    event.preventDefault(); const form = event.currentTarget, data = new FormData(form), id = data.get('id');
    const payload = { slug: data.get('slug').trim().toLowerCase(), first_name: data.get('first_name').trim(), second_name: data.get('second_name').trim(), event_date: data.get('event_date'), event_time: data.get('event_time'), venue: data.get('venue').trim(), address: data.get('address').trim(), hosts: data.get('hosts').trim(), template: data.get('template'), expires_at: new Date(`${data.get('expires_at')}T23:59:59`).toISOString(), published: form.elements.published.checked };
    $('event-status').textContent = t('Сақталуда...', 'Сохраняем...');
    const request = id ? client.from('events').update(payload).eq('id', id) : client.from('events').insert(payload);
    const { error } = await request;
    if (error) { $('event-status').textContent = error.message; return; }
    $('event-status').textContent = t('Сақталды.', 'Сохранено.'); showNotice(t('Шақыру деректері сақталды.', 'Данные приглашения сохранены.')); await refreshEvents();
  });
  $('export-rsvps').addEventListener('click', () => {
    if (!selectedEvent) return;
    const status = { yes: t('Келеді', 'Придёт'), with_partner: t('Жұбайымен келеді', 'Придёт с супругом/супругой'), no: t('Келе алмайды', 'Не сможет прийти') };
    const rows = [[t('Аты', 'Имя'), t('Мәртебесі', 'Статус'), t('Тілегі', 'Пожелание'), t('Жіберілді', 'Отправлено')], ...rsvps.map((row) => [row.guest_name, status[row.attendance] || row.attendance, row.wish, row.created_at])];
    const csv = '\ufeff' + rows.map((row) => row.map(escapeCsv).join(',')).join('\r\n');
    const anchor = document.createElement('a'); anchor.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); anchor.download = `${selectedEvent.slug}-rsvp.csv`; anchor.click(); URL.revokeObjectURL(anchor.href);
  });
  $('new-event-button').addEventListener('click', () => fillEditor(null)); $('cancel-edit').addEventListener('click', () => fillEditor(null)); $('refresh-events').addEventListener('click', refreshEvents);
  const logout = async () => { await client.auth.signOut(); location.reload(); };
  $('logout-button').addEventListener('click', logout); $('denied-logout').addEventListener('click', logout);
  document.addEventListener('shaqyru:language', () => { if (selectedEvent) loadRsvps(selectedEvent); else refreshEvents(); });
  client.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') { hidePanels(); passwordPanel.hidden = false; }
    if (!session) { $('logout-button').hidden = true; }
  });
  start();
})();
