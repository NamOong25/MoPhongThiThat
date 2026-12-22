export function trackSpotlight(root) {
  const motion = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  let frame = 0;
  let surface;

  function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    surface?.classList.remove('spotlight-active');
    surface = undefined;
  }

  root.addEventListener('pointermove', (event) => {
    if (!motion.matches || event.pointerType === 'touch') return;
    const next = event.target.closest('[data-spotlight]') ?? undefined;
    if (surface !== next) {
      reset();
      surface = next;
    }
    if (!surface || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const { left, top, width, height } = surface.getBoundingClientRect();
      if (!width || !height) return;
      const x = (event.clientX - left) / width;
      const y = (event.clientY - top) / height;
      surface.style.setProperty('--spot-x', `${x * 100}%`);
      surface.style.setProperty('--spot-y', `${y * 100}%`);
      surface.style.setProperty('--offset-x', `${(x - .5) * 16}px`);
      surface.style.setProperty('--offset-y', `${(y - .5) * 12}px`);
      surface.classList.add('spotlight-active');
    });
  }, { passive: true });

  root.addEventListener('pointerout', ({ relatedTarget }) => {
    if (surface && (!(relatedTarget instanceof Node) || !surface.contains(relatedTarget))) reset();
  });
  motion.addEventListener('change', reset);
}

// Move the cover art between layouts without scaling or blurring the labels.
export function changeLayout(cards, layout) {
  const covers = [...cards.querySelectorAll('.cover')];
  const animate = matchMedia('(prefers-reduced-motion: no-preference)').matches;
  const before = animate ? covers.map((cover) => cover.getBoundingClientRect()) : [];
  cards.classList.toggle('rows', layout === 'list');
  if (!animate) return;
  const after = covers.map((cover) => cover.getBoundingClientRect());
  covers.forEach((cover, i) => {
    const start = before[i];
    const end = after[i];
    if (!start.width || !end.width || Math.min(start.top, end.top) > innerHeight) return;
    const dx = start.left - end.left;
    const dy = start.top - end.top;
    cover.getAnimations().forEach((animation) => animation.cancel());
    cover.animate([
      { transform: `translate(${dx}px, ${dy}px) scale(${start.width / end.width})` },
      { transform: 'none' },
    ], { duration: 370, easing: 'cubic-bezier(.2,.75,.2,1)' });
  });
}
