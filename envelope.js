function setupEnvelope(style) {
  if (document.getElementById('envelope-intro')) return;
  const dialog = document.createElement('dialog');
  dialog.id = 'envelope-intro';
  dialog.className = 'envelope-intro';
  dialog.tabIndex = -1;
  dialog.setAttribute('aria-label', 'SHAQYRU');
  const stage = document.createElement('div');
  stage.className = 'envelope-stage';
  const flower = style === 'flower' || (!style && document.body.dataset.template === 'rose' && !document.documentElement.classList.contains('custom-envelope'));
  if (flower) {
    stage.classList.add('flower-envelope');
    stage.innerHTML = '<img class="flower-bottom" src="flower-envelope-bottom.webp" alt="" aria-hidden="true"><div class="flower-top" aria-hidden="true"><img src="flower-envelope-top.webp" alt=""><div class="flower-pendant"><img src="flower-envelope-pendant.webp" alt=""></div></div>';
  } else {
    stage.innerHTML = '<div class="envelope-leaf envelope-left" aria-hidden="true"></div><div class="envelope-leaf envelope-right" aria-hidden="true"></div><img class="envelope-seal" src="envelope-seal.png" alt="" aria-hidden="true">';
  }
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'envelope-open';
  const label = document.createElement('span');
  const russian = (sessionStorage.getItem('shaqyru-language') || 'kk') === 'ru';
  label.textContent = russian ? 'Открыть приглашение' : 'Шақыруды ашу';
  button.append(label);
  stage.append(button);
  dialog.append(stage);
  document.body.append(dialog);
  let timer;
  function finish() {
    clearTimeout(timer);
    dialog.close();
    dialog.remove();
    document.body.classList.remove('envelope-active');
  }
  dialog.addEventListener('cancel', (event) => { event.preventDefault(); finish(); });
  button.addEventListener('click', () => {
    if (dialog.classList.contains('is-opening')) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { finish(); return; }
    dialog.classList.add('is-opening');
    button.disabled = true;
    timer = setTimeout(finish, 1650);
  });
  document.body.classList.add('envelope-active');
  dialog.showModal();
  dialog.focus({ preventScroll: true });
}
