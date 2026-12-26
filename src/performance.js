// Use conservative hints at boot, before allocating the shadow atlas and loading the island.
export function lightDevice({ coarse, cores, memory, maxTextureSize }) {
  return coarse || (cores > 0 && cores <= 4) || (memory > 0 && memory <= 4) || maxTextureSize < 8192;
}

// Both modes bound the full-size post-processing passes on dense displays.
export const GRAPHICS = {
  balanced: { label: 'Balanced · 60 fps', fps: 60, dpr: 1.15, pixels: 1600 * 1000, shadow: 2048 },
  low: { label: 'Low power · 30 fps', fps: 30, dpr: 1, pixels: 1280 * 800, shadow: 1536 },
  full: { label: 'Full detail · Uncapped', fps: 0, dpr: 1.5, pixels: Infinity, shadow: 4096 },
};

export function outputScale(profile, width, height, deviceScale) {
  return Math.min(deviceScale, profile.dpr, Math.sqrt(profile.pixels / (width * height)));
}

// Street blends earlier frames into the output. Adjust only the fraction drawn
// afresh, allowing two windows for the street lighting and camera to settle.
export function streetResolution(scale, fps = 60) {
  let ratio = scale > 1.2 ? 0.7 : 1, idle = 2, calm = 3, wait = 5, rose = false;
  return (ms) => {
    if (ms === undefined || idle-- > 0) return ratio;
    if (fps) ms *= fps / 60;
    if (ms > 17.6 && ratio > 0.5) {
      if (rose) wait = Math.min(80, wait * 2);
      rose = false;
      calm = wait;
      ratio = Math.max(0.5, ratio * (ms > 28 ? 0.8 : ms > 20.5 ? 0.9 : 0.94));
    } else if (ms < 17.2 && ratio < 1 && --calm < 0) {
      rose = true;
      calm = ms < 13 ? 3 : wait;
      ratio = Math.min(1, ratio * 1.07);
    }
    return ratio;
  };
}

// Keep the cadence anchored to display timestamps. Don't replay missed frames after a stall.
export function framePacer() {
  let next = 0, previous = 0;
  return {
    reset() { next = previous = 0; },
    due(now, fps, mobileFlight = false) {
      if (!fps) return true;
      const step = 1000 / fps, late = now - next, gap = now - previous;
      previous = now;
      if (mobileFlight && fps === 60) {
        // A whole-ms 60 Hz clock repeats 17, 16, 17. Restarting the budget
        // on each 17 ms tick discards the 16 ms tick and blurs the picture
        // as adaptive resolution steps down. Keep the display phase through
        // rounding and a couple of ms of jitter, even on a faster display.
        if (late < -3) return false;
        if (!next || late >= step || gap > step * 1.5) next = now;
        else if (Math.abs(late) < 1) next += late / 16; // follow gradual refresh drift
        next += step;
        return true;
      }
      if (late < -0.5) return false;
      // Follow the small clock drift of e.g. a 59.94 Hz panel, but carry the
      // remainder on refresh rates that aren't multiples of the requested rate.
      if (!next || late <= 0.5 || gap >= step - 0.5) next = now;
      next += step;
      return true;
    },
  };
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
export function flightResolution(scale, fps = 60) {
  const floor = Math.min(1, 0.6 / scale);
  let ratio = 1, calm = 0, wait = 8, probe = false;
  return (ms) => {
    // A 33 ms frame is on time at 30 fps. Compare elapsed time to the selected budget.
    if (fps) ms *= fps / 60;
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
