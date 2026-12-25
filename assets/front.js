(() => {
  const form = document.getElementById('front-request');
  if (!form) return;
  const {car, part} = form.elements;
  const toggle = document.querySelector('.dtp-request-toggle');
  function openRequest() {
    toggle?.setAttribute('aria-expanded', 'true');
  }
  if (toggle) {
    toggle.hidden = false;
    toggle.addEventListener('click', () => {
      const expanded = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!expanded));
      if (!expanded) form.scrollIntoView({block:'nearest'});
    });
    const revealTarget = () => {
      if (location.hash === '#front-request') {
        openRequest();
        form.scrollIntoView({block:'center'});
      }
    };
    revealTarget();
    window.addEventListener('hashchange', revealTarget);
    if (car.value || part.value || form.elements.phone.value || form.elements.vin.value) openRequest();
  }
  let lastCar = '', lastPart = '';
  document.querySelectorAll('.front-quote').forEach(link => {
    link.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault();
      const card = link.closest('.front-card');
      if (!car.value.trim() || car.value === lastCar) {
        lastCar = car.value = card.dataset.car;
      }
      const notes = part.value.split('\n').filter(line => line !== lastPart);
      const variant = card.querySelector('.front-variant');
      lastPart = variant
        ? card.dataset.product + ' — ' + variant.value
        : card.querySelector('h3').textContent;
      part.value = [lastPart, ...notes].join('\n').trim();
      openRequest();
      form.scrollIntoView({block:'center'});
      car.focus({preventScroll:true});
    });
  });
})();

(() => {
  const viewer = document.querySelector('#front-viewer');
  if (!viewer?.showModal) return;
  const photo = viewer.querySelector('img');
  const caption = viewer.querySelector('span');
  const [close, prev, next] = viewer.querySelectorAll('button');
  const links = [...document.querySelectorAll('.front-photo, .front-extra')];
  let current;
  function show(index) {
    current = (index + links.length) % links.length;
    const link = links[current];
    const title = link.closest('.front-card').querySelector('h3').textContent;
    photo.alt = [title, link.textContent.trim()].filter(Boolean).join(' · ');
    photo.src = link.href;
    caption.textContent = (current + 1) + ' / ' + links.length + ' · ' + photo.alt;
  }
  links.forEach((link, index) => {
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', event => {
      event.preventDefault();
      show(index);
      viewer.showModal();
    });
  });
  close.onclick = () => viewer.close();
  prev.onclick = () => show(current - 1);
  next.onclick = () => show(current + 1);
  viewer.addEventListener('click', event => {
    if (event.target === viewer) viewer.close();
  });
  viewer.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') show(current - 1);
    if (event.key === 'ArrowRight') show(current + 1);
  });
})();
