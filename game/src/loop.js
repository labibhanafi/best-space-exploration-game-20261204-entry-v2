// STARFALL SURVEY — one fixed simulation step. One job: advance the world in
// exactly the same order for the live game and for the deterministic shot scenes.
import { stepShip } from './ship.js';
import { tryScan, updateScan, updateSurvey } from './scan.js';

/** Advance `state` by `dt` seconds with the given held input. */
export function stepWorld(state, input, dt) {
  state.missionClock += dt;
  if (state.docked) {
    // Parked at the dock: no thrust, no scan; the survey channel refuels instead.
    updateSurvey(state, { survey: false, thrust: false }, dt, state.missionClock);
    state.audio.engine(false);
    return;
  }
  if (input.scan) tryScan(state, state.missionClock);
  stepShip(state, input, dt, state.missionClock);
  updateScan(state, dt, state.missionClock);
  updateSurvey(state, input, dt, state.missionClock);
  state.audio.engine(state.ship.thrusting);
}
