// STARFALL SURVEY — what a survey finds. One job: turn a charted site into a
// discovery card, a survey-log entry, Data Cores, Relics, and the next decision.
import { CONFIG } from './config.js';

// Discovery writing, one voice per kind of world. Original text, no borrowed lore.
const FINDINGS = {
  giant: [
    'Skimmed hydrogen off the cloud tops — tanks topped up, storm bands mapped.',
    'A shepherd moon threads the rings; its wake is a perfect survey lane.',
    'Lightning in the upper clouds paints the whole ring system gold.',
  ],
  ember: [
    'Cooled lava tubes wind under the crust — shelter, and old heat to tap.',
    'The cracked plains still glow where the world split open.',
    'Ash dunes hide a vein of bright ore the scanners love.',
  ],
  ocean: [
    'Banded seas run pole to pole; something large moves under the ice shelf.',
    'Plankton blooms glow at night — a whole food web in one sample.',
    'A drowned mountain range breaks the surface at the equator.',
  ],
  verdant: [
    'Canopy forests breathe in slow waves; the air smells of rain and resin.',
    'A river delta braids into a hundred silver channels.',
    'Pollen drifts in the upper air like slow gold dust.',
  ],
  crystal: [
    'The plains are one vast crystal, humming a single low note.',
    'Prism spires split the sunlight into slow rainbows.',
    'A cave of singing glass records every footstep as light.',
  ],
  frost: [
    'Glaciers grind over a buried sea; the ice sings when the wind finds a crack.',
    'Frost ferns bloom across the plains at dawn, gone by noon.',
    'A frozen geyser field vents pale steam into the thin black sky.',
  ],
  storm: [
    'The whole world is one storm — the eye holds still long enough to chart.',
    'Rain falls upward here, caught by winds that never rest.',
    'Lightning walks the cloud decks in slow, patient steps.',
  ],
  derelict: [
    'The old station keeps its logs: a crew that left in a hurry, mid-sentence.',
    'Its reactor is cold, but the star charts in its memory are priceless.',
    'Someone welded the airlock from the inside. We take the charts and go.',
  ],
  ruins: [
    'Stone arches older than any colony, aligned to a star no chart names.',
    'A vault door, open a handspan — inside, a relic warm as a held coal.',
    'The ruins spell a warning in three dead scripts. We copy it anyway.',
  ],
  anomaly: [
    'The whisper is a signal after all — it counts down, patiently, in primes.',
    'Local space hums at a frequency the hull remembers.',
    'The anomaly folds starlight into a shape like a held breath.',
  ],
  choir: [
    'The Starfall Choir is a fleet of lights singing in unison — the Reach, mapped at last.',
  ],
};

const LOG_VERBS = {
  giant: 'charted the rings of',
  ember: 'walked the ash of',
  ocean: 'sounded the seas of',
  verdant: 'mapped the canopy of',
  crystal: 'heard the glass of',
  frost: 'crossed the ice of',
  storm: 'flew the eye of',
  derelict: 'boarded',
  ruins: 'opened',
  anomaly: 'listened to',
  choir: 'answered',
};

/** Stamp a mission-clock time like T+04:12 for the log. */
export function missionTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `T+${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Add a timestamped line to the survey log (newest last, capped at 30). */
export function logLine(state, text) {
  state.log.push({ t: missionTime(state.missionClock), text });
  if (state.log.length > 30) state.log.shift();
}

/** The current mission objective, for the HUD mission line. */
export function missionLine(state) {
  if (state.expeditionOver && state.won) return 'MISSION COMPLETE — THE CHOIR ANSWERS';
  if (state.surveyedCount >= CONFIG.deepSignalAfter) {
    return 'MISSION — ANSWER THE STARFALL CHOIR IN THE FAR CORNER';
  }
  const left = CONFIG.deepSignalAfter - state.surveyedCount;
  return `MISSION — SURVEY ${left} MORE SITE${left === 1 ? '' : 'S'} TO WAKE THE DEEP SIGNAL`;
}

/** Finish a survey: discovery card, log, cores, relics, side effects, the Choir chain. */
export function completeSurvey(state, site, now) {
  const pool = FINDINGS[site.kind];
  const text = pool[(site.id * 7 + state.surveyedCount) % pool.length];
  site.surveyed = true;
  site.discovery = text;
  state.surveyedCount += 1;
  state.cores += site.cores;
  state.relics += site.relics;
  if (site.givesFuel) {
    state.ship.fuel = Math.min(state.ship.maxFuel, state.ship.fuel + 30);
  }
  const relicBit = site.relics > 0 ? ` · +${site.relics} ◆ RELIC${site.relics > 1 ? 'S' : ''}` : '';
  logLine(state, `${LOG_VERBS[site.kind]} ${site.name} — +${site.cores} ⬡${relicBit}${site.givesFuel ? ' · tanks skimmed +30' : ''}`);
  state.discovery = { site, text, until: now + 4.5 };
  state.audio.discovery();
  if (site.relics > 0) state.audio.relic();
  state.events.push({ type: 'survey', text: `${site.name} surveyed` });

  // Six surveys in, the deep signal redraws the far corner of the map.
  if (state.surveyedCount === CONFIG.deepSignalAfter) {
    const choir = state.world.sites.find((s) => s.kind === 'choir');
    choir.revealed = true;
    logLine(state, 'DEEP SIGNAL — the Starfall Choir answers from the far corner');
    state.events.push({ type: 'signal', text: 'The Starfall Choir revealed' });
    state.audio.signal();
  }

  // Surveying the Choir completes the expedition.
  if (site.kind === 'choir') {
    state.expeditionOver = true;
    state.won = true;
    state.audio.win();
  }
}
