(() => {
  const form = document.getElementById('front-request');
  if (!form) return;
  const {car, part} = form.elements;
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
      form.scrollIntoView({block:'center'});
      car.focus({preventScroll:true});
    });
  });
})();
