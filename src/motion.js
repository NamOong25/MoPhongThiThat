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
