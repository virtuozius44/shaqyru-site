const form = document.getElementById('creator-form');
const result = document.getElementById('created-link');
const urlField = document.getElementById('invite-url');
let inviteUrl = '';
const status = document.getElementById('copy-status');
form.addEventListener('submit', async event => {
  event.preventDefault();
  const data = new FormData(form);
  const config = window.SHAQYRU_SUPABASE;
  if (!config?.url || !config?.publishableKey || !window.supabase?.createClient) { result.hidden = false; status.textContent = 'Қазір шақыру жасау мүмкін болмады. Кейінірек қайталап көріңіз.'; return; }
  const button = form.querySelector('button[type="submit"]'); button.disabled = true; status.textContent = 'Сілтеме жасалып жатыр...';
  const db = window.supabase.createClient(config.url, config.publishableKey);
  let slug, error;
  try {
    ({ data: slug, error } = await db.rpc('create_public_event', {
      p_first_name: String(data.get('first')).trim(), p_second_name: String(data.get('second')).trim(),
      p_event_date: data.get('date'), p_event_time: data.get('time'), p_venue: String(data.get('venue')).trim(),
      p_address: String(data.get('address')).trim(), p_hosts: String(data.get('hosts') || '').trim()
    }));
  } catch { error = true; }
  button.disabled = false;
  if (error || !slug) { result.hidden = false; status.textContent = 'Сілтеме жасау мүмкін болмады. Мәліметтерді тексеріп, қайта көріңіз.'; return; }
  inviteUrl = new URL(`invite.html?event=${encodeURIComponent(slug)}`, location.href).href;
  urlField.value = inviteUrl;
  document.getElementById('open-invite').href = inviteUrl;
  document.getElementById('whatsapp-share').href = `https://wa.me/?text=${encodeURIComponent(`Тойымызға шақырамыз! Шақыруды ашыңыз: ${inviteUrl}`)}`;
  status.textContent = ''; result.hidden = false;
  result.scrollIntoView({ behavior: 'smooth', block: 'center' });
});
document.getElementById('copy-link').addEventListener('click', async event => {
  try {
    await navigator.clipboard.writeText(inviteUrl);
  } catch {
    urlField.select(); document.execCommand('copy');
  }
  event.currentTarget.textContent = 'Көшірілді ✓';
  document.getElementById('copy-status').textContent = 'Сілтеме алмасу буферіне көшірілді.';
});
