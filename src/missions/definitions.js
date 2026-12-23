/** Missions as data. goal: climb (metres above ground) | rings ([x, altitude, z]) | land (airport id, optional aim point).
 *  air: start airborne on approach. wind: forced for the mission. par: seconds for three stars. */
const approach = { x: 0, y: 95, z: 4150, speed: 36, throttle: 0.45 };
export const MISSIONS = [
  { id: 'takeoff', name: 'First takeoff', brief: 'Add full power, pull back gently and climb to 150 m.', goal: { climb: 150 }, par: 60 },
  { id: 'rings', name: 'Ring run', brief: 'Take off and fly through all four rings.', goal: { rings: [[0, 70, 3200], [250, 130, 4000], [900, 160, 4300], [1500, 140, 3900]] }, par: 110 },
  { id: 'precision', name: 'On the numbers', brief: 'You are on approach. Land close to the aim point.', goal: { land: 'main', aim: [0, 2300] }, air: approach },
  { id: 'crosswind', name: 'Crosswind landing', brief: 'A strong wind from the west. Keep it on the centreline.', goal: { land: 'main' }, air: approach, wind: { from: 270, speed: 8 } },
  { id: 'hop', name: 'Island hop', brief: 'Take off and land at East Strip.', goal: { land: 'east' } },
];
