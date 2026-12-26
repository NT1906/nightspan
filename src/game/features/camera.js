// Cameras: the driving camera (camera/chase.js), photo mode on F (camera/photo.js) and replay on V (camera/replay.js).
import { createChase } from './camera/chase.js'; import { createPhoto } from './camera/photo.js'; import { createReplay } from './camera/replay.js'; import './camera/studio.css';
export default (game) => {
  const chase = createChase(game), photo = createPhoto(game), replay = createReplay(game); let gap = true;
  // Photo and replay go before every other feature, whatever its order: their keys and their picture win. The driving camera goes last, so any other camera wins over it.
  game.on('ready', () => game.features.unshift({ n: 'studio', update(dt, f) {
    if (photo.on) photo.update(dt, f); else if (replay.on) replay.update(dt, f);
    else { replay.record(f); if (!game.inputLock && !game.paused) { if (game.input.pressed('KeyF')) photo.open(); else if (game.input.pressed('KeyV')) replay.open(f); } }
  }, camera(dt, f) { return photo.on ? photo.camera(dt) : replay.on ? replay.camera(dt, f) : false; } }));
  game.on('open', ({ what }) => { if (what === 'photo') photo.open(); });
  return { order: 1000, update() { if (gap) game.ctx.cut = true; gap = true; }, camera(dt, f) { gap = false; return chase.place(dt, f); } }; // gap: another camera had the last frame. The chase camera carries on where it was; it snaps by itself if the car was moved
};
