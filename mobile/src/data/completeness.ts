import type { PlayerProfile } from './types';

export type CompletenessItem = {
  id: string;
  label: string;
  done: boolean;
  optional: boolean;
};

export type Completeness = {
  done: number;
  total: number;
  items: CompletenessItem[];
};

/** The short setup, plus a name and a photo. Optional pieces still count. */
export function profileCompleteness(profile: PlayerProfile, hasPhoto: boolean): Completeness {
  const items: CompletenessItem[] = [
    { id: 'sport', label: 'Sport', done: Boolean(profile.sport), optional: false },
    { id: 'position', label: 'Position', done: profile.positions.length > 0, optional: false },
    { id: 'year', label: 'Grad year', done: profile.gradYear > 0, optional: false },
    {
      id: 'place',
      label: 'Location',
      done: Boolean(profile.homeState) || profile.preferredRegions.length > 0,
      optional: false,
    },
    { id: 'gpa', label: 'GPA', done: profile.gpa != null, optional: true },
    { id: 'club', label: 'Club', done: profile.clubTeam.trim().length >= 2, optional: true },
    { id: 'photo', label: 'Photo', done: hasPhoto, optional: true },
    { id: 'bio', label: 'Bio line', done: profile.proudOf.trim().length >= 2, optional: true },
    { id: 'name', label: 'Name', done: profile.name.trim().length >= 2, optional: true },
  ];
  return { done: items.filter((item) => item.done).length, total: items.length, items };
}
