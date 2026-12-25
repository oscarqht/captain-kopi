// Use conservative hints at boot, before allocating the shadow atlas and loading the island.
export function lightDevice({ coarse, cores, memory, maxTextureSize }) {
  return coarse || (cores > 0 && cores <= 4) || (memory > 0 && memory <= 4) || maxTextureSize < 8192;
}

// Sample only live play. A single hitch should not trigger another allocation.
export function frameWindow() {
  let seconds = 0, frames = 0;
  return {
    reset() { seconds = frames = 0; },
    sample(dt) {
      seconds += Math.min(dt, 0.08);
      frames++;
      if (seconds < 1.6) return;
      const ms = seconds * 1000 / frames;
      this.reset();
      return ms;
    },
  };
}

// Keep the canvas stable. Step down quickly, probe for spare capacity slowly, and
// back off if the last probe failed (including on displays limited to 60 Hz).
export function flightResolution(scale) {
  const floor = Math.min(1, 0.6 / scale);
  let ratio = 1, calm = 0, wait = 8, probe = false;
  return (ms) => {
    if (ms > 23 && ratio > floor) {
      if (probe) wait = Math.min(80, wait * 2);
      probe = false;
      ratio = Math.max(floor, Math.round((ratio - (ms > 34 ? 0.4 : 0.2)) * 10) / 10);
    } else if (ms < 17.2 && ratio < 1) {
      if (++calm < wait) return ratio;
      probe = true;
      ratio = Math.min(1, Math.round((ratio + 0.2) * 10) / 10);
    }
    calm = 0;
    return ratio;
  };
}
