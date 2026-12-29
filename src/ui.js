// Everything on top of the picture: touch controls, the list of things to do, and photo mode.
const $ = i => document.getElementById(i);
import { isTouch } from './tier.js';
/**
 * Answer to the finger going down. iPhones send no click at all while another finger is on the joystick. Clicks still
 * count for keyboards and VoiceOver.
 */
export function tap(el, fn) {
  let last = 0;
  el.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') return;
    last = e.timeStamp;
    fn(e);
  });
  el.addEventListener('click', e => {
    if (e.timeStamp - last > 900) fn(e);
  });
}

/**
 * thumb stick and buttons. `stick` is read by the game every frame: x right, y down, both -1..1; run is set when
 * pushed to the edge
 */
export function touchControls(press) {
  const stick = { x: 0, y: 0, on: false, run: false, end() {} };
  if (!isTouch) return stick;
  document.body.classList.add('touch');
  const pad = $('pad'),
    nub = pad.firstElementChild;
  let id = null;
  const move = e => {
    const r = pad.getBoundingClientRect(),
      R = r.width / 2;
    let x = (e.clientX - r.left - R) / (R * 0.72),
      y = (e.clientY - r.top - R) / (R * 0.72);
    const l = Math.hypot(x, y);
    stick.run = l > 1.12;
    if (l > 1) {
      x /= l;
      y /= l;
    }
    stick.on = l > 0.18;
    stick.x = x;
    stick.y = y;
    pad.classList.toggle('run', stick.run);
    nub.style.transform = `translate(${x * R * 0.62}px,${y * R * 0.62}px)`;
  };
  const end = e => {
    if (e.pointerId !== id) return;
    id = null;
    stick.on = stick.run = false;
    stick.x = stick.y = 0;
    nub.style.transform = '';
    pad.classList.remove('run');
  };
  stick.end = () => end({ pointerId: id });
  pad.addEventListener('pointerdown', e => {
    id = e.pointerId;
    try {
      pad.setPointerCapture(id);
    } catch {
      /* a synthetic pointer */
    }
    move(e);
  });
  pad.addEventListener('pointermove', e => {
    if (e.pointerId === id) move(e);
  });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(n, end);
  for (const b of document.querySelectorAll('[data-k]'))
    if (b.closest('#more')) {
      // A swipe must scroll the menu without firing the button under the finger.
      b.addEventListener('click', () => {
        press(b.dataset.k);
        $('more').hidden = true;
      });
    } else tap(b, () => press(b.dataset.k));
  tap($('moreBtn'), () => {
    $('more').hidden = !$('more').hidden;
  });
  // Safari would otherwise zoom, bounce the page or open its own menus
  addEventListener(
    'touchmove',
    e => {
      if (!e.target.closest?.('#todo, #more')) e.preventDefault();
    },
    { passive: false },
  );
  for (const n of ['gesturestart', 'gesturechange', 'dblclick'])
    addEventListener(n, e => e.preventDefault(), { passive: false });
  addEventListener('contextmenu', e => {
    if (e.target.id !== 'shot') e.preventDefault();
  });
  if (/iPhone|iPod/.test(navigator.userAgent) && !navigator.standalone) $('tip').hidden = false;
  return stick;
}

/** a short list of things a dog might do today; ticks are remembered on this computer */
const LIST = [
  ['treats', 'Sniff out all the treats'],
  ['fetch', 'Fetch the ball three times', 3],
  ['eat', 'Eat dinner'],
  ['drink', 'Have a drink of water'],
  ['bed', "Curl up in Charlie's bed"],
  ['couch', 'Nap on the good couch'],
  ['big', 'Steal the big bed upstairs'],
  ['lawn', 'Roll about on the back lawn'],
  ['garage', 'Let yourself into the garage'],
  ['street', 'Bark at the street'],
  ['jumper', 'Wear the red jumper'],
];
export function todo(onDone) {
  let got = {};
  try {
    got = JSON.parse(localStorage.getItem('charlie-day') || '{}') || {};
  } catch {
    /* private browsing */
  }
  const el = $('todo'),
    full = ([id, , n = 1]) => (got[id] || 0) >= n;
  const show = () => {
    const next = LIST.find(L => !full(L));
    $('dayBtn').innerHTML =
      `<b>L</b>To do ${LIST.filter(full).length} / ${LIST.length}${next ? `<i>${next[1]}</i>` : ''}`;
    el.querySelector('ul').innerHTML = LIST.map(
      L =>
        `<li class="${full(L) ? 'done' : ''}">${L[1]}${L[2] && !full(L) && got[L[0]] ? ` (${got[L[0]]} of ${L[2]})` : ''}</li>`,
    ).join('');
    el.querySelector('b').textContent = `${LIST.filter(full).length} of ${LIST.length} done`;
  };
  show();
  const save = () => {
    try {
      localStorage.setItem('charlie-day', JSON.stringify(got));
    } catch {
      /* fine */
    }
    show();
  };
  const close = () => {
      el.hidden = true;
    },
    toggle = () => {
      el.hidden = !el.hidden;
    };
  $('dayBtn').onclick = () => {
    toggle();
    $('dayBtn').blur();
  };
  tap($('dayX'), close);
  addEventListener('pointerdown', e => {
    if (!el.hidden && e.target.tagName === 'CANVAS' && isTouch) close();
  });
  return {
    did(id) {
      const L = LIST.find(l => l[0] === id);
      if (!L || full(L)) return;
      got[id] = (got[id] || 0) + 1;
      save();
      if (full(L)) onDone(L[1], LIST.every(full));
    },
    toggle,
    close,
    reset() {
      got = {};
      save();
    },
  };
}

/**
 * photo mode hides everything else and offers to keep the picture. `take` draws a fresh frame and hands over the
 * finished jpeg
 */
export function photo(take, toast) {
  const flash = () => {
      $('shutter').classList.add('go');
      setTimeout(() => $('shutter').classList.remove('go'), 60);
    },
    two = n => String(n).padStart(2, '0');
  const save = () =>
    take(async b => {
      if (!b) return toast('That photo could not be saved');
      const n = new Date(),
        name = `Charlie ${n.getFullYear()}-${two(n.getMonth() + 1)}-${two(n.getDate())} ${two(n.getHours())}.${two(n.getMinutes())}.${two(n.getSeconds())}.jpg`,
        url = URL.createObjectURL(b);
      flash();
      if (!isTouch) {
        const a = document.createElement('a');
        a.href = url;
        a.download = name;
        a.click();
        $('snap').textContent = 'Saved to Downloads';
        setTimeout(() => ($('snap').textContent = 'Save photo'), 1800);
        setTimeout(() => URL.revokeObjectURL(url), 5e3);
        return;
      }
      const f = new File([b], name, { type: 'image/jpeg' });
      if (navigator.canShare?.({ files: [f] }))
        try {
          await navigator.share({ files: [f] });
          return URL.revokeObjectURL(url);
        } catch (e) {
          if (e.name === 'AbortError') return URL.revokeObjectURL(url);
        }
      const im = $('shot');
      im.src = url;
      $('shotbox').hidden = false;
      $('shotbox').querySelector('button').onclick = () => {
        $('shotbox').hidden = true;
        im.removeAttribute('src');
        URL.revokeObjectURL(url);
      }; // over plain Wi-Fi Safari has no share sheet, but a picture on the page can be held and kept
    });
  const on = () => document.body.classList.contains('photo'),
    toggle = () => document.body.classList.toggle('photo');
  $('snap').onclick = save;
  $('unphoto').onclick = toggle;
  return { save, on, toggle };
}
