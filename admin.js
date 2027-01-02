(() => {
  const $ = (id) => document.getElementById(id);
  const setup = $('setup-notice'), loginPanel = $('login-panel'), passwordPanel = $('password-reset-panel'), denied = $('denied-panel'), dashboard = $('dashboard');
  const config = window.SHAQYRU_SUPABASE || {};
  let client, events = [], selectedEvent = null, rsvps = [];
  let eventsRequest = 0, rsvpRequest = 0, savingEvent = false, mediaRequest = 0, mediaUrls = [];
  const mediaSlots = { cover: ['Бастапқы экран', 'Начальный экран'], envelope: ['Конверт', 'Обложка конверта'], background: ['Фон', 'Фон'], gallery: ['Галерея', 'Галерея'], decor: ['Декор', 'Декор'], music: ['Фондық музыка', 'Фоновая музыка'] };
  const mediaLabel = (slot) => t(...(mediaSlots[slot] || [slot, slot]));
  const t = (kk, ru) => (sessionStorage.getItem('shaqyru-language') || 'kk') === 'ru' ? ru : kk;
  const showNotice = (message, error = false) => { const el = $('admin-notice'); el.textContent = message; el.hidden = false; el.classList.toggle('error', error); };
  const hidePanels = () => { setup.hidden = true; loginPanel.hidden = true; passwordPanel.hidden = true; denied.hidden = true; dashboard.hidden = true; };
  const escapeCsv = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;
  function applyEventFilters() {
    const query = $('event-search').value.trim().toLocaleLowerCase();
    const filter = $('event-filter').value;
    let visible = 0;
    for (const item of $('events-list').querySelectorAll('.event-item')) {
      const matches = item.dataset.search.includes(query) && (filter === 'all' || item.dataset.status === filter);
      item.hidden = !matches;
      if (matches) visible++;
    }
    $('event-count').textContent = t(`Көрсетілді: ${visible} / ${events.length}`, `Показано: ${visible} / ${events.length}`);
  }
  $('event-search').addEventListener('input', applyEventFilters);
  $('event-filter').addEventListener('change', applyEventFilters);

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
    const requestId = ++eventsRequest;
    const { data, error } = await client.from('events').select('*').order('created_at', { ascending: false });
    if (requestId !== eventsRequest) return;
    if (error) { showNotice(error.message, true); return; }
    const seenIds = new Set(), seenSlugs = new Set();
    let slugConflict = false;
    events = (data || []).filter((event) => {
      if (seenIds.has(event.id)) return false;
      if (seenSlugs.has(event.slug)) { slugConflict = true; return false; }
      seenIds.add(event.id); seenSlugs.add(event.slug); return true;
    });
    if (slugConflict) showNotice(t('Бірдей сілтеме атауы бар жазбалар табылды. Ең жаңасы көрсетілді.', 'Найдены записи с одинаковым адресом ссылки. Показана самая новая.'), true);
    $('events-list').replaceChildren();
    if (!events.length) {
      const empty = document.createElement('p'); empty.className = 'empty-cell'; empty.textContent = t('Әзірге шақыру жоқ.', 'Пока приглашений нет.'); $('events-list').append(empty);
    }
    events.forEach(renderEvent);
    applyEventFilters();
    if (selectedEvent) {
      selectedEvent = events.find((event) => event.id === selectedEvent.id) || null;
      if (selectedEvent) await loadRsvps(selectedEvent);
    }
  }

  function renderEvent(event) {
    const item = document.createElement('article'); item.className = `event-item${selectedEvent?.id === event.id ? ' selected' : ''}`;
    item.dataset.search = [event.first_name, event.second_name, event.slug, event.venue].join(' ').toLocaleLowerCase();
    item.dataset.status = new Date(event.expires_at).getTime() <= Date.now() ? 'expired' : event.published ? 'live' : 'draft';
    const pick = document.createElement('button'); pick.type = 'button'; pick.className = 'event-pick';
    const title = document.createElement('strong'); title.textContent = `${event.first_name} & ${event.second_name}`;
    const subtitle = document.createElement('small'); subtitle.textContent = `${event.event_date} · ${event.slug}`;
    pick.append(title, subtitle); pick.addEventListener('click', () => { loadRsvps(event); fillEditor(event); });
    const info = document.createElement('div');
    const status = document.createElement('label'); status.className = 'publish-switch';
    const expired = new Date(event.expires_at).getTime() <= Date.now();
    const toggle = document.createElement('input'); toggle.type = 'checkbox'; toggle.checked = event.published && !expired;
    toggle.setAttribute('aria-label', t('Қонақтарға қолжетімділік', 'Доступ для гостей'));
    const pill = document.createElement('span'); pill.className = `status-pill${toggle.checked ? '' : ' off'}`;
    pill.textContent = expired ? t('Мерзімі өтті', 'Срок истёк') : event.published ? t('Қосулы', 'Включено') : t('Өшірулі', 'Выключено');
    toggle.addEventListener('change', async () => {
      const published = toggle.checked; toggle.disabled = true;
      if (published && expired) {
        toggle.checked = false; toggle.disabled = false;
        showNotice(t('Алдымен шақыру мерзімін ұзартыңыз.', 'Сначала продлите срок действия приглашения.'), true); return;
      }
      try {
        const { error } = await client.from('events').update({ published }).eq('id', event.id);
        if (error) throw error;
        event.published = published;
        item.dataset.status = published ? 'live' : 'draft';
        applyEventFilters();
        pill.textContent = published ? t('Қосулы', 'Включено') : t('Өшірулі', 'Выключено');
        pill.classList.toggle('off', !published);
        if ($('event-form').elements.id.value === event.id) $('event-form').elements.published.checked = published;
        showNotice(published ? t('Шақыру қосылды.', 'Приглашение включено.') : t('Шақыру өшірілді.', 'Приглашение отключено.'));
      } catch (error) {
        toggle.checked = event.published; showNotice(error.message || t('Қате', 'Ошибка'), true);
      } finally { toggle.disabled = false; }
    });
    status.append(toggle, pill); info.append(pick, status);
    const actions = document.createElement('div'); actions.className = 'event-actions';
    const edit = document.createElement('button'); edit.type = 'button'; edit.textContent = t('Өңдеу', 'Изменить'); edit.addEventListener('click', () => { loadRsvps(event); fillEditor(event); });
    const link = document.createElement('button'); link.type = 'button'; link.textContent = t('Сілтеме', 'Ссылка'); link.addEventListener('click', () => openInvitation(event));
    const copy = document.createElement('button'); copy.type = 'button'; copy.textContent = t('Көшіру', 'Копировать'); copy.addEventListener('click', async () => {
      const url = new URL('invite.html', location.href); url.searchParams.set('event', event.slug);
      try { await navigator.clipboard.writeText(url.href); showNotice(t('Шақыру сілтемесі көшірілді.', 'Ссылка приглашения скопирована.')); }
      catch { showNotice(t('Сілтемені көшіру мүмкін болмады.', 'Не удалось скопировать ссылку.'), true); }
    });
    const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = t('Жою', 'Удалить'); remove.addEventListener('click', () => deleteEvent(event));
    actions.append(edit, copy, link, remove); item.append(info, actions); $('events-list').append(item);
  }

  async function loadRsvps(event) {
    const requestId = ++rsvpRequest;
    if (selectedEvent?.id !== event.id) loadMedia(event);
    const list = $('events-list');
    const scrollTop = list.scrollTop;
    selectedEvent = event; list.replaceChildren(); events.forEach(renderEvent);
    applyEventFilters();
    list.scrollTop = scrollTop;
    $('rsvp-heading').textContent = `${event.first_name} & ${event.second_name}`;
    const { data, error } = await client.from('rsvps').select('id,guest_name,attendance,wish,created_at').eq('event_id', event.id).order('created_at', { ascending: false });
    if (requestId !== rsvpRequest || selectedEvent?.id !== event.id) return;
    if (error) { showNotice(error.message, true); return; }
    rsvps = data || []; $('export-rsvps').disabled = false;
    const yes = rsvps.filter((row) => row.attendance === 'yes' || row.attendance === 'with_partner').length;
    const no = rsvps.filter((row) => row.attendance === 'no').length;
    $('rsvp-stats').replaceChildren();
    [[t('Барлығы', 'Всего'), rsvps.length], [t('Келеді', 'Придут'), yes], [t('Келмейді', 'Не придут'), no]].forEach(([label, count]) => {
      const chip = document.createElement('span'); chip.className = 'stat-chip'; const b = document.createElement('b'); b.textContent = count; chip.append(b, document.createTextNode(label)); $('rsvp-stats').append(chip);
    });
    const body = $('rsvp-rows'); body.replaceChildren();
    if (!rsvps.length) { const row = document.createElement('tr'); const cell = document.createElement('td'); cell.colSpan = 5; cell.className = 'empty-cell'; cell.textContent = t('Жауаптар әлі жоқ.', 'Ответов пока нет.'); row.append(cell); body.append(row); return; }
    const statuses = { yes: t('Келеді', 'Придёт'), with_partner: t('Жұбайымен келеді', 'Придёт с супругом/супругой'), no: t('Келе алмайды', 'Не сможет прийти'), pending: t('Тек тілек қалдырды', 'Оставил(а) только пожелание') };
    rsvps.forEach((guest) => {
      const row = document.createElement('tr');
      [guest.guest_name, statuses[guest.attendance] || guest.attendance, guest.wish || '—', new Date(guest.created_at).toLocaleString((sessionStorage.getItem('shaqyru-language') || 'kk') === 'ru' ? 'ru-RU' : 'kk-KZ')].forEach((value) => { const cell = document.createElement('td'); cell.textContent = value; row.append(cell); });
      const action = document.createElement('td');
      const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'plain-button wish-remove';
      remove.textContent = t('Жауапты жою', 'Удалить');
      remove.setAttribute('aria-label', t('Қонақтың жауабын жою', 'Удалить запись гостя'));
      remove.addEventListener('click', () => removeRsvp(event, guest, remove));
      action.append(remove);
      row.append(action);
      body.append(row);
    });
  }

  async function removeRsvp(event, guest, button) {
    const message = t(
      `«${guest.guest_name}» жауабы мен тілегін біржола жоясыз ба?`,
      `Удалить всю запись «${guest.guest_name}», включая статус и пожелание? Восстановить её будет нельзя.`
    );
    if (!confirm(message)) return;
    button.disabled = true;
    try {
      const { data, error } = await client.from('rsvps').delete().eq('id', guest.id).eq('event_id', event.id).select('id');
      if (error) throw error;
      if (!data?.length) throw new Error(t('Жазба табылмады.', 'Запись не найдена.'));
      showNotice(t('Жауап жойылды.', 'Запись удалена.'));
      if (selectedEvent?.id === event.id) await loadRsvps(selectedEvent);
    } catch (error) {
      button.disabled = false;
      showNotice(error.message || t('Жауапты жою мүмкін болмады.', 'Не удалось удалить запись.'), true);
    }
  }

  function clearMediaUrls() {
    mediaUrls.forEach((url) => URL.revokeObjectURL(url)); mediaUrls = [];
  }

  async function loadMedia(event) {
    const requestId = ++mediaRequest;
    clearMediaUrls(); $('media-list').replaceChildren(); $('media-status').textContent = '';
    $('media-controls').hidden = !event;
    $('media-heading').textContent = event ? `${event.first_name} & ${event.second_name}` : t('Шақыруды таңдаңыз', 'Выберите приглашение');
    $('media-help').textContent = event ? t('Фото мен музыканы осы шақыруға қосыңыз.', 'Добавьте фотографии и музыку к этому приглашению.') : t('Фото мен музыка қосу үшін тізімнен шақыруды таңдаңыз.', 'Выберите событие в списке, чтобы добавить фотографии и музыку.');
    if (!event) return;
    $('media-status').textContent = t('Жүктелуде...', 'Загрузка...');
    try {
      const { data, error } = await client.from('event_assets').select('*').eq('event_id', event.id).order('created_at');
      if (requestId !== mediaRequest) return;
      if (error) throw error;
      $('media-status').textContent = data.length ? '' : t('Әзірге файл жоқ.', 'Файлов пока нет.');
      for (const asset of data) {
        const row = document.createElement('div'); row.className = 'media-item';
        const preview = document.createElement(asset.slot === 'music' ? 'audio' : 'img');
        if (asset.slot === 'music') preview.controls = true; else preview.alt = mediaLabel(asset.slot);
        const name = document.createElement('span'); name.textContent = `${mediaLabel(asset.slot)} · ${asset.file_name}`;
        const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'plain-button'; remove.textContent = t('Жою', 'Удалить');
        remove.addEventListener('click', async () => {
          if (!confirm(t('Осы файлды жою керек пе?', 'Удалить этот файл?'))) return;
          remove.disabled = true;
          const { error: dbError } = await client.from('event_assets').delete().eq('id', asset.id);
          if (dbError) { remove.disabled = false; $('media-status').textContent = dbError.message; return; }
          const { error: storageError } = await client.storage.from('invitation-media').remove([asset.object_path]);
          if (selectedEvent?.id === event.id) {
            await loadMedia(event);
            if (storageError) $('media-status').textContent = t('Файл қоймада қалды.', 'Файл остался в хранилище.') + ' ' + storageError.message;
          }
        });
        row.append(preview, name, remove); $('media-list').append(row);
        client.storage.from('invitation-media').download(asset.object_path).then(({ data: blob }) => {
          if (!blob || requestId !== mediaRequest) return;
          const url = URL.createObjectURL(blob); mediaUrls.push(url); preview.src = url;
        }).catch(() => {});
      }
    } catch (error) {
      if (requestId === mediaRequest) $('media-status').textContent = error.message || t('Файлдар жүктелмеді.', 'Не удалось загрузить файлы.');
    }
  }

  $('media-form').addEventListener('change', (event) => {
    if (event.target.name !== 'slot') return;
    const file = $('media-form').elements.file;
    file.accept = event.target.value === 'music' ? 'audio/mpeg,.mp3' : 'image/jpeg,image/png,image/webp';
    file.value = '';
  });
  let uploadingMedia = false;
  $('media-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!selectedEvent || uploadingMedia) return;
    const form = event.currentTarget, slot = form.elements.slot.value, file = form.elements.file.files[0], eventId = selectedEvent.id;
    const extensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3' };
    const extension = extensions[file?.type];
    if (!extension || (slot === 'music') !== (extension === 'mp3') || file.size > 20971520) {
      $('media-status').textContent = t('JPEG, PNG, WebP немесе MP3 таңдаңыз. Шегі 20 МБ.', 'Выберите JPEG, PNG, WebP или MP3 до 20 МБ.'); return;
    }
    uploadingMedia = true; const submit = form.querySelector('[type="submit"]'); submit.disabled = true;
    $('media-status').textContent = t('Жүктелуде...', 'Загрузка...');
    const path = `${eventId}/${crypto.randomUUID()}.${extension}`;
    let uploaded = false;
    try {
      const { error: uploadError } = await client.storage.from('invitation-media').upload(path, file, { contentType: file.type, upsert: false });
      if (uploadError) throw uploadError;
      uploaded = true;
      const { error } = await client.from('event_assets').insert({ event_id: eventId, slot, object_path: path, file_name: file.name.slice(0, 160) });
      if (error) throw error;
      uploaded = false; form.elements.file.value = '';
      if (selectedEvent?.id === eventId) await loadMedia(selectedEvent);
    } catch (error) {
      if (uploaded) await client.storage.from('invitation-media').remove([path]);
      if (selectedEvent?.id === eventId) $('media-status').textContent = error.code === '23505'
        ? t('Бұл бөлімде файл бар. Алдымен оны жойыңыз.', 'В этом разделе уже есть файл. Сначала удалите его.')
        : error.message || t('Жүктеу мүмкін болмады.', 'Не удалось загрузить файл.');
    } finally { uploadingMedia = false; submit.disabled = false; }
  });

  function openInvitation(event) {
    const url = new URL('invite.html', location.href); url.searchParams.set('event', event.slug); window.open(url.href, '_blank', 'noopener');
  }

  function fillEditor(event) {
    const form = $('event-form'); form.elements.id.value = event?.id || '';
    for (const key of ['slug', 'first_name', 'second_name', 'event_date', 'event_time', 'venue', 'address', 'hosts', 'template']) form.elements[key].value = event?.[key] || '';
    if (!event) form.elements.template.value = 'shanyrak';
    form.elements.expires_at.value = event?.expires_at?.slice(0, 10) || new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10);
    form.elements.published.checked = Boolean(event?.published);
    form.elements.envelope_style.value = event?.envelope_style || (event?.envelope_intro ? (event.template === 'rose' ? 'flower' : 'classic') : 'none');
    $('envelope-status').textContent = '';
    $('editor-eyebrow').textContent = event ? t('ШАҚЫРУДЫ ӨҢДЕУ', 'РЕДАКТИРОВАТЬ ПРИГЛАШЕНИЕ') : t('ЖАҢА ЖАЗБА', 'НОВОЕ ПРИГЛАШЕНИЕ');
    $('event-status').textContent = '';
    if (!event) form.elements.event_date.value = '';
    $('editor-title')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function deleteEvent(event) {
    if (!confirm(t(`«${event.first_name} & ${event.second_name}» шақыруын және барлық RSVP жауаптарын жоясыз ба?`, `Удалить приглашение «${event.first_name} & ${event.second_name}» и все RSVP?`))) return;
    const { data: assets } = await client.from('event_assets').select('object_path').eq('event_id', event.id);
    const { error } = await client.from('events').delete().eq('id', event.id);
    if (error) { showNotice(error.message, true); return; }
    let cleanupError = null;
    if (assets?.length) {
      const result = await client.storage.from('invitation-media').remove(assets.map((asset) => asset.object_path));
      cleanupError = result.error;
    }
    if (selectedEvent?.id === event.id) { selectedEvent = null; ++rsvpRequest; loadMedia(null); $('rsvp-heading').textContent = t('Шақыруды таңдаңыз', 'Выберите приглашение'); $('rsvp-rows').replaceChildren(); $('rsvp-stats').replaceChildren(); $('export-rsvps').disabled = true; }
    showNotice(cleanupError
      ? t('Шақыру жойылды, файлдар қоймада қалды.', 'Приглашение удалено, файлы остались в хранилище.')
      : t('Шақыру жойылды.', 'Приглашение удалено.'), Boolean(cleanupError)); await refreshEvents();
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
    event.preventDefault();
    if (savingEvent) return;
    const form = event.currentTarget, data = new FormData(form), id = data.get('id');
    const payload = { slug: data.get('slug').trim().toLowerCase(), first_name: data.get('first_name').trim(), second_name: data.get('second_name').trim(), event_date: data.get('event_date'), event_time: data.get('event_time'), venue: data.get('venue').trim(), address: data.get('address').trim(), hosts: data.get('hosts').trim(), template: data.get('template'), expires_at: new Date(`${data.get('expires_at')}T23:59:59`).toISOString(), published: form.elements.published.checked };
    payload.envelope_style = form.elements.envelope_style.value;
    payload.envelope_intro = payload.envelope_style !== 'none';
    $('event-status').textContent = t('Сақталуда...', 'Сохраняем...');
    savingEvent = true;
    const submit = form.querySelector('[type="submit"]'); submit.disabled = true;
    let error;
    try {
      if (payload.envelope_style === 'custom') {
        if (!id) throw new Error(t('Алдымен шақыруды сақтаңыз және конверт суретін жүктеңіз.', 'Сначала сохраните приглашение и загрузите изображение конверта.'));
        const { data: asset, error: assetError } = await client.from('event_assets').select('id').eq('event_id', id).eq('slot', 'envelope').maybeSingle();
        if (assetError) throw assetError;
        if (!asset) throw new Error(t('Алдымен конверт суретін жүктеңіз.', 'Сначала загрузите изображение конверта.'));
      }
      const request = id ? client.from('events').update(payload).eq('id', id) : client.from('events').insert(payload);
      ({ error } = await request);
    } catch (failure) {
      error = failure;
    } finally {
      savingEvent = false; submit.disabled = false;
    }
    if (error) { $('event-status').textContent = error.message || t('Сақтау мүмкін болмады.', 'Не удалось сохранить.'); return; }
    $('event-status').textContent = t('Сақталды.', 'Сохранено.'); showNotice(t('Шақыру деректері сақталды.', 'Данные приглашения сохранены.')); await refreshEvents();
    if (!id) {
      const saved = events.find((item) => item.slug === payload.slug);
      if (saved && form.elements.slug.value.trim().toLowerCase() === payload.slug && !form.elements.id.value) {
        form.elements.id.value = saved.id;
      }
    }
  });
  $('export-rsvps').addEventListener('click', () => {
    if (!selectedEvent) return;
    const status = { yes: t('Келеді', 'Придёт'), with_partner: t('Жұбайымен келеді', 'Придёт с супругом/супругой'), no: t('Келе алмайды', 'Не сможет прийти') };
    const rows = [[t('Аты', 'Имя'), t('Мәртебесі', 'Статус'), t('Тілегі', 'Пожелание'), t('Жіберілді', 'Отправлено')], ...rsvps.map((row) => [row.guest_name, status[row.attendance] || row.attendance, row.wish, row.created_at])];
    const csv = '\ufeff' + rows.map((row) => row.map(escapeCsv).join(',')).join('\r\n');
    const anchor = document.createElement('a'); anchor.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); anchor.download = `${selectedEvent.slug}-rsvp.csv`; anchor.click(); URL.revokeObjectURL(anchor.href);
  });
  $('new-event-button').addEventListener('click', () => fillEditor(null)); $('cancel-edit').addEventListener('click', () => fillEditor(null)); $('refresh-events').addEventListener('click', refreshEvents);
  $('preview-event').addEventListener('click', () => {
    const form = $('event-form'), values = new FormData(form);
    const url = new URL('invite.html', location.href);
    for (const [field, param] of Object.entries({ first_name: 'first', second_name: 'second', event_date: 'date', event_time: 'time', venue: 'venue', address: 'address', hosts: 'hosts', template: 'template' })) {
      if (values.get(field)) url.searchParams.set(param, values.get(field));
    }
    url.searchParams.set('preview', '1');
    if (['flower', 'classic'].includes(values.get('envelope_style'))) url.searchParams.set('envelope', values.get('envelope_style'));
    window.open(url.href, '_blank', 'noopener');
  });
  $('save-envelope').addEventListener('click', async () => {
    const form = $('event-form'), id = form.elements.id.value;
    const status = $('envelope-status'), button = $('save-envelope');
    if (!id) {
      status.textContent = t('Алдымен шақыруды сақтаңыз.', 'Сначала сохраните приглашение.');
      return;
    }
    const style = form.elements.envelope_style.value;
    button.disabled = true;
    status.textContent = t('Сақталуда...', 'Сохраняем...');
    try {
      if (style === 'custom') {
        const { data, error } = await client.from('event_assets').select('id').eq('event_id', id).eq('slot', 'envelope').maybeSingle();
        if (error) throw error;
        if (!data) throw new Error(t('Алдымен конверт суретін жүктеңіз.', 'Сначала загрузите изображение конверта в раздел ресурсов.'));
      }
      const { error } = await client.from('events').update({ envelope_style: style, envelope_intro: style !== 'none' }).eq('id', id);
      if (error) throw error;
      const item = events.find((entry) => entry.id === id);
      if (item) { item.envelope_style = style; item.envelope_intro = style !== 'none'; }
      if (form.elements.id.value === id) status.textContent = t('Конверт сақталды.', 'Настройка конверта сохранена.');
    } catch (error) {
      if (form.elements.id.value === id) status.textContent = error.message || t('Сақтау мүмкін болмады.', 'Не удалось сохранить.');
    } finally { button.disabled = false; }
  });
  const logout = async () => { await client.auth.signOut(); location.reload(); };
  $('logout-button').addEventListener('click', logout); $('denied-logout').addEventListener('click', logout);
  document.addEventListener('shaqyru:language', () => {
    if (dashboard.hidden) return;
    applyEventFilters();
    if (selectedEvent) loadRsvps(selectedEvent); else refreshEvents();
  });
  client.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') { hidePanels(); passwordPanel.hidden = false; }
    if (!session) { $('logout-button').hidden = true; }
  });
  start();
})();
