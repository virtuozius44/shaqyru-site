const form = document.getElementById('creator-form');
const result = document.getElementById('created-link');
const urlField = document.getElementById('invite-url');
let inviteUrl = '';
form.addEventListener('submit', event => {
  event.preventDefault();
  const data = new FormData(form);
  const params = new URLSearchParams();
  for (const key of ['first', 'second', 'date', 'time', 'venue', 'address', 'hosts']) {
    const value = String(data.get(key) || '').trim();
    if (value) params.set(key, value);
  }
  inviteUrl = new URL(`invite.html?${params}`, location.href).href;
  urlField.value = inviteUrl;
  document.getElementById('open-invite').href = inviteUrl;
  document.getElementById('whatsapp-share').href = `https://wa.me/?text=${encodeURIComponent(`Тойымызға шақырамыз! Шақыруды ашыңыз: ${inviteUrl}`)}`;
  result.hidden = false;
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
