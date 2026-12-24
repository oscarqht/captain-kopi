/**
 * The trailer. Its button is on the home screen from the moment the page opens, so there is something to watch while the city loads:
 * a still, until a few silent seconds of the film can play in it. Pressed, it shows the whole film, with sound.
 * Both films are files of their own beside the game's (public/). Without them the home screen does without the button.
 */
export function createTrailer() {
  const card = document.getElementById('watch'), teaser = card.querySelector('video'), box = document.getElementById('film'), film = box.querySelector('video'), sorry = box.querySelector('p');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || !!navigator.connection?.saveData; // then the still will do
  let home = true; // the home screen is up
  const s = { open: false, sound: null }; // open: the film has the screen. sound: the game's own, which makes way for it
  const tease = () => { if (calm) return; if (home && !s.open) teaser.play().catch(() => { /* not without a touch, says the browser: the still stays */ }); else teaser.pause(); };
  /** For every change of screen: on for the home screen. */
  s.home = (on) => { home = on; tease(); };

  teaser.onplaying = () => card.classList.add('live'); teaser.onerror = () => { card.hidden = true; };
  if (!calm) { teaser.src = 'trailer-teaser.mp4'; tease(); }

  card.onclick = () => { s.open = true; tease(); s.sound?.rest(true); sorry.hidden = true; film.muted = s.sound?.on === false; film.src = 'trailer.mp4'; box.showModal(); film.play().catch(() => { /* its own button is there to press */ }); };
  box.querySelector('button').onclick = film.onended = () => box.close();
  film.onerror = () => { sorry.hidden = !s.open; };
  box.onkeydown = (e) => e.stopPropagation(); // the film has keys of its own; none of these are for the game
  box.onclose = () => { s.open = false; if (document.fullscreenElement) document.exitFullscreen(); else if (film.webkitDisplayingFullscreen) film.webkitExitFullscreen(); film.removeAttribute('src'); film.load(); s.sound?.rest(false); tease(); }; // letting go of the film frees its memory
  return s;
}
