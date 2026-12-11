import { createFilmScene } from './film-scene.js';

export async function create(ctx) {
  return createFilmScene('s3', ctx);
}
