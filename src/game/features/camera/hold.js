// Stops the solo world for a camera tool and gives back exactly what it took. ui: the tool's panel; everything else in #ui is hidden meanwhile.
export function createHold(game) {
  let lock = false, pause = false, on = false, orig = null; const ctx = game.ctx;
  return {
    get on() { return on; },
    take(draw) { // draw(render, dt): called instead of the pipeline, in the same task as the picture
      on = true; lock = pause = false; this.keep(); game.root.classList.add('studio'); const p = ctx.pipeline, own = p.render; orig = own; p.render = (dt) => draw((d) => own.call(p, d), dt);
    },
    keep() { if (!game.paused) { game.paused = true; pause = true; } if (!game.inputLock) { game.inputLock = true; lock = true; } }, // the menu lets go of its own pause just before or after we open
    release() { if (!on) return; on = false; ctx.pipeline.render = orig; orig = null; if (pause) game.paused = false; if (lock) game.inputLock = false; game.root.classList.remove('studio'); ctx.cut = true; },
  };
}
