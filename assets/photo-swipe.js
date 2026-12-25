document.querySelectorAll('#front-viewer, .glass-case dialog').forEach(viewer => {
  const photo = viewer.querySelector('img');
  const [, prev, next] = viewer.querySelectorAll('button');
  if (!photo || !prev || !next) return;
  photo.style.touchAction = 'pan-y pinch-zoom';
  let start;
  const reset = () => { start = null; };
  viewer.addEventListener('touchstart', event => {
    reset();
    if (event.target !== photo || event.touches.length !== 1 || window.visualViewport?.scale > 1.01) return;
    start = event.touches[0];
  }, {passive: true});
  viewer.addEventListener('touchend', event => {
    const from = start;
    reset();
    if (!from || event.touches.length || window.visualViewport?.scale > 1.01) return;
    const to = event.changedTouches[0];
    const dx = to.clientX - from.clientX;
    const dy = to.clientY - from.clientY;
    if (Math.abs(dx) >= 40 && Math.abs(dx) > 1.5 * Math.abs(dy)) {
      (dx < 0 ? next : prev).click();
    }
  }, {passive: true});
  viewer.addEventListener('touchcancel', reset);
  viewer.addEventListener('close', reset);
});
