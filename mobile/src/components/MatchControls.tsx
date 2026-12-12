import { useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  academicNote,
  activeFilterCount,
  catalogOptions,
  EMPTY_MATCH_FILTERS,
  sizeNote,
  divisionShort,
  type AcademicFilter,
  type MatchFilters,
  type MatchSort,
} from '../data/matches';
import { stateName } from '../data/regions';
import type { PlayerProfile, Program, Region, SchoolSize } from '../data/types';
import { SIZE_LABEL } from '../data/types';
import { colors, radius } from '../theme';
import { AppText, Chip } from './ui';

const ACADEMIC_OPTIONS: { id: AcademicFilter; label: string }[] = [
  { id: 'any', label: 'Any academics' },
  { id: 'strong', label: 'Strong' },
  { id: 'in-range', label: 'In range' },
  { id: 'stretch', label: 'Stretch' },
];

const SORTS: { id: MatchSort; label: string }[] = [
  { id: 'fit', label: 'Best fit' },
  { id: 'name', label: 'A–Z' },
  { id: 'division', label: 'Division' },
];

const SIZES: SchoolSize[] = ['small', 'medium', 'large'];

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

export function MatchControls({
  profile,
  programs,
  filters,
  onChange,
  sort,
  onSort,
  showSort,
}: {
  profile: PlayerProfile;
  programs: Program[];
  filters: MatchFilters;
  onChange: (next: MatchFilters) => void;
  sort: MatchSort;
  onSort: (next: MatchSort) => void;
  showSort: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [statesOpen, setStatesOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const options = catalogOptions(programs, profile);
  const count = activeFilterCount(filters);
  const academics = academicNote(programs, profile);
  const sizes = sizeNote(programs, profile);

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <Pressable accessibilityRole="button" onPress={() => setOpen((value) => !value)} style={styles.filterButton}>
          <AppText variant="caption" color={colors.ink} style={styles.filterLabel}>
            {open ? 'Hide filters' : count > 0 ? `Filters · ${count}` : 'Filters'}
          </AppText>
        </Pressable>
        {count > 0 ? (
          <Pressable accessibilityRole="button" onPress={() => onChange(EMPTY_MATCH_FILTERS)} hitSlop={8}>
            <AppText variant="caption" color={colors.green}>
              Clear
            </AppText>
          </Pressable>
        ) : null}
      </View>
      {showSort ? (
        <View style={styles.chips}>
          {SORTS.map((option) => (
            <Chip key={option.id} label={option.label} selected={sort === option.id} onPress={() => onSort(option.id)} />
          ))}
        </View>
      ) : null}
      {open ? (
        <View style={styles.panel}>
          <AppText variant="label">Division</AppText>
          {!profile.openToAllLevels && profile.levels.length > 0 ? (
            <AppText variant="caption">
              These are the levels on your profile. Tap one to narrow further. Change the list under Where you want to play.
            </AppText>
          ) : null}
          <View style={styles.chips}>
            {options.divisions.map((division) => (
              <Chip
                key={division}
                label={divisionShort(division)}
                selected={filters.divisions.includes(division)}
                onPress={() => onChange({ ...filters, divisions: toggle(filters.divisions, division) })}
              />
            ))}
          </View>
          <AppText variant="label">Region</AppText>
          <View style={styles.chips}>
            {options.regions.map((region) => (
              <Chip
                key={region}
                label={region}
                selected={filters.regions.includes(region)}
                onPress={() => onChange({ ...filters, regions: toggle<Region>(filters.regions, region) })}
              />
            ))}
          </View>
          <AppText variant="label">State</AppText>
          <Pressable accessibilityRole="button" onPress={() => setStatesOpen(true)} style={styles.stateButton}>
            <AppText variant="headline" color={filters.states.length > 0 ? colors.ink : colors.muted}>
              {filters.states.length > 0 ? filters.states.map((code) => stateName(code)).join(', ') : 'Any state in the catalog'}
            </AppText>
          </Pressable>
          {options.hasSize ? (
            <>
              <AppText variant="label">School size</AppText>
              <View style={styles.chips}>
                {SIZES.map((size) => (
                  <Chip
                    key={size}
                    label={SIZE_LABEL[size].split(' · ')[0]}
                    selected={filters.sizes.includes(size)}
                    onPress={() => onChange({ ...filters, sizes: toggle(filters.sizes, size) })}
                  />
                ))}
              </View>
              {sizes ? <AppText variant="caption">{sizes}</AppText> : null}
            </>
          ) : (
            <AppText variant="caption">{sizes}</AppText>
          )}
          {options.academicReady ? (
            <>
              <AppText variant="label">Academic fit</AppText>
              <View style={styles.chips}>
                {ACADEMIC_OPTIONS.map((option) => (
                  <Chip
                    key={option.id}
                    label={option.label}
                    selected={filters.academic === option.id}
                    onPress={() => onChange({ ...filters, academic: option.id })}
                  />
                ))}
              </View>
              <AppText variant="caption">
                Strong means you’re at the published number. In range is close. Stretch is further below. Schools without a comparable number are hidden while this is on.
              </AppText>
            </>
          ) : null}
          {academics ? <AppText variant="caption">{academics}</AppText> : null}
        </View>
      ) : null}
      <Modal visible={statesOpen} animationType="slide" transparent onRequestClose={() => setStatesOpen(false)}>
        <View style={styles.backdrop}>
          <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <View style={styles.sheetHead}>
              <AppText variant="headline">States in this catalog</AppText>
              <Pressable accessibilityRole="button" onPress={() => setStatesOpen(false)} hitSlop={8}>
                <AppText variant="caption" color={colors.green}>
                  Done
                </AppText>
              </Pressable>
            </View>
            <FlatList
              data={options.states}
              keyExtractor={(code) => code}
              renderItem={({ item }) => {
                const selected = filters.states.includes(item);
                return (
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: selected }}
                    onPress={() => onChange({ ...filters, states: toggle(filters.states, item) })}
                    style={styles.stateRow}
                  >
                    <AppText variant="body" color={selected ? colors.greenDark : colors.ink}>
                      {stateName(item)}
                    </AppText>
                    {selected ? (
                      <AppText variant="caption" color={colors.green}>
                        Selected
                      </AppText>
                    ) : null}
                  </Pressable>
                );
              }}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  filterButton: {
    backgroundColor: colors.white,
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: colors.line,
  },
  filterLabel: { fontFamily: 'Outfit_700Bold' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  panel: { gap: 8, backgroundColor: colors.white, borderRadius: radius.lg, padding: 14 },
  stateButton: {
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  backdrop: { flex: 1, backgroundColor: 'rgba(23, 33, 28, 0.35)', justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '80%',
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    backgroundColor: colors.bg,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 16,
  },
  sheetHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  stateRow: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
