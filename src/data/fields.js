// Labels and units for the fields of data.species shown in the interface.

// Morphological traits, in the order they are listed in the menus and the species card.
export const TRAITS = {
  beakLengthCulmen: { label: 'Beak length (culmen)', unit: 'mm' },
  beakLengthNares: { label: 'Beak length (nares)', unit: 'mm' },
  beakWidth: { label: 'Beak width', unit: 'mm' },
  beakDepth: { label: 'Beak depth', unit: 'mm' },
  wingLength: { label: 'Wing length', unit: 'mm' },
  secondary1: { label: 'Secondary length', unit: 'mm' },
  kippsDistance: { label: "Kipp's distance", unit: 'mm' },
  handWingIndex: { label: 'Hand-wing index', unit: '' },
  tailLength: { label: 'Tail length', unit: 'mm' },
  tarsusLength: { label: 'Tarsus length', unit: 'mm' },
  mass: { label: 'Body mass', unit: 'g' },
}

// The dataset codes migration as 1, 2, 3.
export const MIGRATION = { 1: 'Sedentary', 2: 'Partial migrant', 3: 'Migratory' }

// Categorical fields used to group species in the Groups view.
export const GROUPS = {
  trophicNiche: { label: 'Diet (trophic niche)' },
  trophicLevel: { label: 'Trophic level' },
  primaryLifestyle: { label: 'Primary lifestyle' },
  habitat: { label: 'Habitat' },
  migration: { label: 'Migration', names: MIGRATION },
}

/** Display name of a group value, e.g. groupName('migration', 3) → 'Migratory'. */
export function groupName(groupKey, value) {
  return GROUPS[groupKey].names?.[value] ?? String(value)
}

/** Menu text of a trait, e.g. 'Wing length (mm)'. */
export function traitLabel(key) {
  const { label, unit } = TRAITS[key]
  return unit ? `${label} (${unit})` : label
}
