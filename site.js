/* Shared by the home page and the gallery: opening photos, and the page
   going dark when the night photos come round. */
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

// A photo pasted as a plain <img> gets a link, a title and a name for the address bar.
document.querySelectorAll('.photos > img').forEach(img => {
  const file = decodeURIComponent(img.getAttribute('src').split('/').pop());
  const title = img.alt || file.replace(/\.[^.]+$/, '').replace(/\s*-\s*Sony.*$/i, '').trim();
  const link = document.createElement('a');
  img.alt = title;
  link.className = 'photo';
  link.href = img.src;
  link.dataset.title = title;
  link.id = title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
  img.replaceWith(link);
  link.append(img);
  const shape = () => link.classList.toggle('wide', img.naturalWidth > img.naturalHeight);
  if (img.complete) shape(); else img.addEventListener('load', shape, { once: true });
});

const photos = [...document.querySelectorAll('.photos > .photo')];
photos.forEach(p => { p.draggable = p.firstElementChild.draggable = false; });
const thumb = i => photos[i].querySelector('img');

/* Night: every photo from the one marked data-night onwards */
const firstNight = photos.findIndex(p => 'night' in p.dataset);
const isNight = i => firstNight >= 0 && i >= firstNight;
const sideways = matchMedia('(min-width: 721px)');
const strip = document.querySelector('.strip');
let waiting = false;
function light() {
  waiting = false;
  if (firstNight < 0) return;
  const box = photos[firstNight].getBoundingClientRect();
  const dark = strip && sideways.matches ? box.left < innerWidth * .62 : box.top < innerHeight * .55;
  document.body.classList.toggle('dark', dark);
}
const lightSoon = () => { if (!waiting) { waiting = true; requestAnimationFrame(light); } };
addEventListener('scroll', lightSoon, { passive: true, capture: true });
addEventListener('resize', lightSoon);
addEventListener('load', light);
light();

/* The open photo */
const viewer = document.createElement('dialog');
viewer.id = 'viewer';
viewer.setAttribute('aria-label', 'Photo');
viewer.innerHTML = '<img alt=""><div><p><b></b> <span></span></p><nav>' +
  '<button type="button">Previous</button><button type="button">Next</button><button type="button">Close</button></nav></div>';
document.body.append(viewer);
const big = viewer.querySelector('img');
const [previousButton, nextButton, closeButton] = viewer.querySelectorAll('button');
let current = -1;

function fill(i) {
  current = i;
  const small = thumb(i);
  const w = small.naturalWidth || +small.getAttribute('width');
  const h = small.naturalHeight || +small.getAttribute('height');
  if (w && h) big.style.setProperty('--ratio', w / h);
  big.src = small.currentSrc || small.src;
  big.alt = small.alt;
  viewer.classList.toggle('dark', isNight(i));
  viewer.querySelector('b').textContent = photos[i].dataset.title || small.alt;
  viewer.querySelector('span').textContent = (i + 1) + '/' + photos.length;
  // The small copy shows at once; the large one takes over when it is ready.
  const large = new Image();
  large.src = photos[i].href;
  large.decode().then(() => {
    if (current !== i) return;
    big.style.setProperty('--ratio', large.naturalWidth / large.naturalHeight);
    big.src = large.src;
    for (const by of [1, -1]) new Image().src = photos[(i + by + photos.length) % photos.length].href;
  }).catch(() => {});
}

// Runs a change to the page as one movement, where the browser can.
function move(from, change, to) {
  const now = async () => { change(); await big.decode().catch(() => {}); };
  if (still || !document.startViewTransition || document.visibilityState !== 'visible') return void now();
  if (from) from.style.viewTransitionName = 'photo';
  const done = document.startViewTransition(async () => {
    if (from) from.style.viewTransitionName = '';
    await now();
    if (to) to.style.viewTransitionName = 'photo';
  });
  done.ready.catch(() => {});
  done.finished.finally(() => { if (to) to.style.viewTransitionName = ''; });
}
const onScreen = el => { const b = el.getBoundingClientRect(); return b.right > 0 && b.left < innerWidth && b.bottom > 0 && b.top < innerHeight; };

function show(i) {
  if (viewer.open) { if (i !== current) move(null, () => fill(i)); return; }
  const small = thumb(i);
  move(onScreen(small) ? small : null, () => { fill(i); viewer.showModal(); }, big);
}
function hide() {
  if (!viewer.open) return;
  const small = thumb(current);
  if (!onScreen(small)) small.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
  move(big, () => { viewer.close(); current = -1; light(); }, small);
  history.scrollRestoration = 'auto';
}

// Each open photo has its own address, such as …/photography/#ocean, and Back closes it.
const addressed = () => photos.findIndex(p => p.id && p.id === decodeURIComponent(location.hash.slice(1)));
const follow = () => { const i = addressed(); if (i >= 0) show(i); else hide(); };
function open(i) {
  history.scrollRestoration = 'manual';
  history.pushState({ viewer: true }, '', '#' + photos[i].id);
  show(i);
}
function step(by) {
  const i = (current + by + photos.length) % photos.length;
  history.replaceState(history.state, '', '#' + photos[i].id);
  show(i);
}
function close() {
  if (history.state && history.state.viewer) return history.back();
  history.replaceState(null, '', location.pathname + location.search);
  hide();
}
addEventListener('popstate', follow);
photos.forEach((p, i) => p.addEventListener('click', e => {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey) return;
  e.preventDefault();
  open(i);
}));
previousButton.addEventListener('click', () => step(-1));
nextButton.addEventListener('click', () => step(1));
closeButton.addEventListener('click', close);
big.addEventListener('click', close);
viewer.addEventListener('cancel', e => { e.preventDefault(); close(); });
viewer.addEventListener('keydown', e => {
  if (e.key === 'ArrowLeft') step(-1);
  if (e.key === 'ArrowRight') step(1);
});
let touchX = null, touchY = 0;
viewer.addEventListener('touchstart', e => {
  const zoomed = window.visualViewport && visualViewport.scale > 1.05;
  touchX = e.touches.length === 1 && !zoomed ? e.touches[0].clientX : null;
  touchY = e.touches[0].clientY;
}, { passive: true });
viewer.addEventListener('touchend', e => {
  if (touchX === null) return;
  const x = e.changedTouches[0].clientX - touchX, y = e.changedTouches[0].clientY - touchY;
  touchX = null;
  if (Math.abs(x) > 50 && Math.abs(x) > Math.abs(y) * 1.5) step(x < 0 ? 1 : -1);
});
follow();

/* Home page on a computer: the wheel, the arrow keys and dragging all move the
   photos sideways, and they glide to a stop. */
if (strip) {
  let target = 0, at = 0, last = 0, running = false;
  const end = () => strip.scrollWidth - strip.clientWidth;
  function frame(now) {
    const dt = Math.min(now - last, 50);
    last = now;
    at += (target - at) * (1 - Math.exp(-dt / 120));
    if (Math.abs(target - at) < .4) { at = target; running = false; }
    strip.scrollLeft = at;
    if (running) requestAnimationFrame(frame);
  }
  function glide(to) {
    if (!running) { at = strip.scrollLeft; last = performance.now(); }
    target = Math.max(0, Math.min(end(), to));
    if (still) { strip.scrollLeft = target; return; }
    if (!running) { running = true; requestAnimationFrame(frame); }
  }
  const goal = () => running ? target : strip.scrollLeft;

  strip.addEventListener('wheel', e => {
    if (!sideways.matches || e.ctrlKey) return;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { running = false; return; }
    e.preventDefault();
    glide(goal() + e.deltaY * (e.deltaMode === 1 ? 32 : 1.15));
  }, { passive: false });

  addEventListener('keydown', e => {
    if (viewer.open || !sideways.matches || e.metaKey || e.ctrlKey || e.altKey) return;
    const by = { ArrowRight: .5, ArrowDown: .5, PageDown: .9, ArrowLeft: -.5, ArrowUp: -.5, PageUp: -.9 }[e.key];
    if (by) glide(goal() + innerWidth * by);
    else if (e.key === 'Home') glide(0);
    else if (e.key === 'End') glide(end());
    else return;
    e.preventDefault();
  });

  let grab = null, dragged = false;
  strip.addEventListener('pointerdown', e => {
    dragged = false;
    if (e.pointerType !== 'mouse' || e.button || !sideways.matches) return;
    grab = { x: e.clientX, from: strip.scrollLeft, lastX: e.clientX, time: e.timeStamp, speed: 0 };
    running = false;
  });
  addEventListener('pointermove', e => {
    if (!grab) return;
    if (Math.abs(e.clientX - grab.x) > 5) { dragged = true; strip.classList.add('dragging'); }
    if (!dragged) return;
    const dt = Math.max(1, e.timeStamp - grab.time);
    grab.speed = grab.speed * .6 + (grab.lastX - e.clientX) / dt * .4;
    grab.lastX = e.clientX;
    grab.time = e.timeStamp;
    glide(grab.from + grab.x - e.clientX);
  });
  const release = e => {
    if (grab && dragged && e.timeStamp - grab.time < 80) glide(target + grab.speed * 320);
    grab = null;
    strip.classList.remove('dragging');
  };
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
  strip.addEventListener('click', e => { if (dragged) { e.preventDefault(); e.stopPropagation(); dragged = false; } }, true);
}
