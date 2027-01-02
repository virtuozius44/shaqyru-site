(() => {
  if (new URLSearchParams(location.search).get('preview') !== '1') return;
  document.getElementById('preview-banner').hidden = false;
  document.addEventListener('submit', (event) => {
    if (event.target.matches('#rsvp-form, #wish-form')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      const status = document.getElementById(event.target.id === 'rsvp-form' ? 'rsvp-status' : 'wish-status');
      status.textContent = (sessionStorage.getItem('shaqyru-language') || 'kk') === 'ru'
        ? 'В режиме предпросмотра ответы не сохраняются.' : 'Алдын ала көру режимінде жауаптар сақталмайды.';
    }
  }, true);
})();
