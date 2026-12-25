(() => {
  const gallery = document.querySelector('.glass-case');
  const dialog = gallery?.querySelector('dialog');
  if (!dialog?.showModal) return;
  const links = [...gallery.querySelectorAll('a')];
  const [close, prev, next] = dialog.querySelectorAll('button');
  const photo = dialog.querySelector('img');
  let current;
  function show(index) {
    current = (index + links.length) % links.length;
    const link = links[current];
    photo.alt = link.querySelector('img').alt;
    photo.src = link.href;
    dialog.querySelector('span').textContent = link.querySelector('span').textContent;
  }
  links.forEach((link, i) => link.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    show(i);
    dialog.showModal();
  }));
  close.onclick = () => dialog.close();
  prev.onclick = () => show(current - 1);
  next.onclick = () => show(current + 1);
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') show(current - 1);
    if (event.key === 'ArrowRight') show(current + 1);
  });
})();
