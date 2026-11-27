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

// One-sentence meaning of each category, shown when hovering the tags of the species card.
// Based on the definitions in the AVONET paper (Tobias et al. 2022, Ecology Letters).
export const DESCRIPTIONS = {
  trophicNiche: {
    Frugivore: 'At least 60% of its food is fruit.',
    Granivore: 'At least 60% of its food is seeds.',
    Nectarivore: 'At least 60% of its food is nectar.',
    'Herbivore terrestrial': 'At least 60% of its food is plants on land (leaves, buds, …).',
    'Herbivore aquatic': 'At least 60% of its food is plants in water (algae, water plants).',
    Invertivore: 'At least 60% of its food is invertebrates (insects, spiders, worms, …).',
    Vertivore: 'At least 60% of its food is land vertebrates (mammals, birds, reptiles, …).',
    'Aquatic predator': 'At least 60% of its food is animals caught in water (fish, …).',
    Scavenger: 'At least 60% of its food is carrion or refuse.',
    Omnivore: 'No single food source makes up 60% of its diet.',
  },
  primaryLifestyle: {
    Aerial: 'Spends much of its time flying and feeds on the wing.',
    Terrestrial: 'Spends most of its time on the ground.',
    Insessorial: 'Spends most of its time perched in trees, bushes or other vegetation.',
    Aquatic: 'Spends most of its time swimming or in water.',
    Generalist: 'No single lifestyle dominates.',
  },
  migration: {
    Sedentary: 'Does not migrate.',
    'Partial migrant': 'Only part of the population migrates.',
    Migratory: 'Most or all of the population migrates.',
  },
  habitat: {
    Forest: 'Mainly lives in forest (closed tree cover).',
    Woodland: 'Mainly lives in open woodland (scattered trees).',
    Shrubland: 'Mainly lives in shrubland and scrub.',
    Grassland: 'Mainly lives in grassland, savanna or steppe.',
    Desert: 'Mainly lives in desert or other very dry, open land.',
    Rock: 'Mainly lives on cliffs, rocky areas or bare mountains.',
    Wetland: 'Mainly lives in marshes, swamps or lake shores.',
    Riverine: 'Mainly lives along rivers and streams.',
    Coastal: 'Mainly lives on coasts: beaches, mudflats, mangroves.',
    Marine: 'Mainly lives at sea, coming ashore mostly to breed.',
    'Human Modified': 'Mainly lives in places shaped by people: farmland, gardens, towns.',
  },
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
