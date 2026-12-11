import { createFilmScene } from './film-scene.js';

export async function create(ctx) {
  return createFilmScene('s5', ctx);
}
