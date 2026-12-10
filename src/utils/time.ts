import type { TimePhase } from '../types';

export function getChennaiIstHours(): number {
  const now = new Date();
  const utcMinutes =
    now.getUTCHours() * 60 +
    now.getUTCMinutes() +
    now.getUTCSeconds() / 60;
  const istMinutes = (utcMinutes + 330) % 1440;
  return istMinutes / 60;
}

export function formatSimTime(hour: number): string {
  const normalized = ((hour % 24) + 24) % 24;
  const totalMins = Math.round(normalized * 60) % 1440;
  const hh = String(Math.floor(totalMins / 60)).padStart(2, '0');
  const mm = String(totalMins % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function getTimePhase(hour: number): TimePhase {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 5.25 && h < 6.75) return 'Dawn';
  if (h >= 6.75 && h < 11.0) return 'Morning';
  if (h >= 11.0 && h < 14.5) return 'Midday';
  if (h >= 14.5 && h < 17.0) return 'Afternoon';
  if (h >= 17.0 && h < 18.35) return 'Golden Hour';
  if (h >= 18.35 && h < 19.5) return 'Dusk';
  return 'Night';
}
