/** Landing grade from sink rate (m/s) and the airframe's crash limit. Pure, so missions can score with it later. */
export function gradeLanding(sink, crashSink) {
  if (sink < 0.8) return { stars: 3, label: 'Smooth landing' };
  if (sink < 1.8) return { stars: 2, label: 'Good landing' };
  return { stars: 1, label: sink < crashSink * 0.75 ? 'Firm landing' : 'Hard landing' };
}
