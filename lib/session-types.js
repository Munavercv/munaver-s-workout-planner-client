import {
  Activity,
  Bike,
  Dumbbell,
  Flame,
  Flower2,
  Footprints,
  Mountain,
  PersonStanding,
  StretchHorizontal,
  Trophy,
  Waves,
} from 'lucide-react';

/** Built-in session types; users can add their own in Settings or the plan editor. */
export const PRESET_SESSION_TYPES = [
  'Strength',
  'Running',
  'Cycling',
  'Swimming',
  'Walking',
  'HIIT',
  'Yoga',
  'Mobility',
  'Hiking',
  'Sports',
];

const ICONS = {
  strength: Dumbbell,
  running: Footprints,
  cycling: Bike,
  swimming: Waves,
  walking: PersonStanding,
  hiit: Flame,
  yoga: Flower2,
  mobility: StretchHorizontal,
  stretching: StretchHorizontal,
  hiking: Mountain,
  sports: Trophy,
};

export const sessionTypeIcon = (type) => ICONS[String(type).toLowerCase()] || Activity;

/** Presets + the user's custom types, de-duplicated (case-insensitive). */
export function allSessionTypes(custom = []) {
  const seen = new Set();
  return [...PRESET_SESSION_TYPES, ...custom].filter((t) => {
    const k = t.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
