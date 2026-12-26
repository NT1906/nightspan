// Does the player's car p run into car c soon if nobody does anything? (pure) -> null or { secs, side: which way c should swerve, + = its right }.
export function threat(p, c, T, body) {
  const fx = Math.sin(c.h), fz = -Math.cos(c.h), dx = c.x - p.x, dz = c.z - p.z, rvx = p.vx - fx * c.v, rvz = p.vz - fz * c.v, w = Math.hypot(rvx, rvz); if (w < 7) return null;
  const ux = rvx / w, uz = rvz / w, along = dx * ux + dz * uz; if (along < 0) return null; const secs = Math.max(0, along - T.len / 2 - body.L) / w; if (secs > 2.2) return null;
  const miss = dx * -uz + dz * ux; if (Math.abs(miss) > T.wid / 2 + body.W + 0.35) return null; // offset of c from the line p is coming along
  const rx = -fz, rz = fx, across = rx * -uz + rz * ux; if (Math.abs(across) < 0.25) return { secs, side: 0 }; return { secs, side: Math.sign(across) * (miss >= 0 ? 1 : -1) }; // the way that widens the gap
}
