import './styles/main.css';
import { initAnchors } from './ui/anchors.js';
import { initForm } from './ui/form.js';
import { initSound } from './ui/sound.js';
import { initLabels } from './core/labels.js';
import { initDebug } from './core/debug.js';
import { bus } from './core/bus.js';

const html = document.documentElement;

initLabels();
initAnchors();
initForm();
initSound();
initDebug();

if (html.classList.contains('is-film')) {
  bus.mode = 'film';
  import('./core/film.js')
    .then((m) => m.startFilm())
    .catch((err) => {
      console.warn('Film layer could not start, showing the still presentation.', err);
      import('./core/static.js').then((m) => m.switchToStatic('error'));
    });
} else {
  import('./core/static.js').then((m) => m.startStatic());
}
