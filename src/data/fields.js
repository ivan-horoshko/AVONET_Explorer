// Labels and units for the fields of data.species shown in the interface.

// Morphological traits, in the order they are listed in the menus and the species card.
// `help` is the definition from the "Metadata" sheet of AVONET1_Birdlife.xlsx (AVONET data,
// Tobias et al. 2022), shown by the "?" of the Trait menu.
export const TRAITS = {
  beakLengthCulmen: {
    label: 'Beak length (culmen)',
    unit: 'mm',
    help: 'Length from the tip of the beak to the base of the skull.',
  },
  beakLengthNares: {
    label: 'Beak length (nares)',
    unit: 'mm',
    help: 'Length from the anterior edge of the nostrils to the tip of the beak.',
  },
  beakWidth: {
    label: 'Beak width',
    unit: 'mm',
    help: 'Width of the beak at the anterior edge of the nostrils.',
  },
  beakDepth: {
    label: 'Beak depth',
    unit: 'mm',
    help: 'Depth of the beak at the anterior edge of the nostrils.',
  },
  wingLength: {
    label: 'Wing length',
    unit: 'mm',
    help: 'Length from the carpal joint (bend of the wing) to the tip of the longest primary on the unflattened wing.',
  },
  secondary1: {
    label: 'Secondary length',
    unit: 'mm',
    help: "Length from the carpal joint (bend of the wing) to the tip of the first secondary, the outermost secondary next to the innermost primary feather. Roughly wing length minus Kipp's distance.",
  },
  kippsDistance: {
    label: "Kipp's distance",
    unit: 'mm',
    help: 'Length from the tip of the first secondary feather to the tip of the longest primary.',
  },
  handWingIndex: {
    label: 'Hand-wing index',
    unit: '',
    help: "100 × Kipp's distance / wing length, i.e. Kipp's distance corrected for wing size.",
  },
  tailLength: {
    label: 'Tail length',
    unit: 'mm',
    help: 'Distance between the tip of the longest tail feather (rectrix) and the point where the two central rectrices protrude from the skin.',
  },
  tarsusLength: {
    label: 'Tarsus length',
    unit: 'mm',
    help: 'Length of the tarsus (lower leg) from the posterior notch between tibia and tarsus to the end of the last scale of the acrotarsium (at the bend of the foot).',
  },
  mass: {
    label: 'Body mass',
    unit: 'g',
    help: 'Body mass as a species average, including both males and females.',
  },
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

// Meaning of each category, shown in the tooltips of the species tags and in the filter help.
// Taken from the "Metadata" sheet of AVONET1_Birdlife.xlsx (AVONET data, Tobias et al. 2022),
// only slightly shortened ("species obtaining …" -> "Obtains …").
export const DESCRIPTIONS = {
  trophicNiche: {
    Frugivore: 'Obtains at least 60% of its food resources from fruit.',
    Granivore: 'Obtains at least 60% of its food resources from seeds or nuts.',
    Nectarivore: 'Obtains at least 60% of its food resources from nectar.',
    'Herbivore terrestrial':
      'Obtains at least 60% of its food resources from other plant materials in non-aquatic systems, including leaves, buds, whole flowers etc.',
    'Herbivore aquatic':
      'Obtains at least 60% of its food resources from plant materials in aquatic systems, including algae and aquatic plant leaves.',
    Invertivore:
      'Obtains at least 60% of its food resources from invertebrates in terrestrial systems, including insects, worms, arachnids, etc.',
    Vertivore:
      'Obtains at least 60% of its food resources from vertebrate animals in terrestrial systems, including mammals, birds, reptiles etc.',
    'Aquatic predator':
      'Obtains at least 60% of its food resources from vertebrate and invertebrate animals in aquatic systems, including fish, crustacea, molluscs, etc.',
    Scavenger: 'Obtains at least 60% of its food resources from carrion, offal or refuse.',
    Omnivore: 'Uses multiple niches, within or across trophic levels, in relatively equal proportions.',
  },
  primaryLifestyle: {
    Aerial: 'Spends much of the time in flight, and hunts or forages predominantly on the wing.',
    Terrestrial:
      'Spends the majority of its time on the ground, where it obtains food while either walking or hopping (including species that wade in water with their body raised above it).',
    Insessorial:
      'Spends much of the time perching above the ground, either in branches of trees and other vegetation (arboreal), or on other raised substrates including rocks, buildings, posts and wires.',
    Aquatic:
      "Spends much of the time sitting on water, and obtains food while afloat or when diving under the water's surface.",
    Generalist: 'Has no primary lifestyle because it spends time in different lifestyle classes.',
  },
  migration: {
    Sedentary: 'Does not migrate.',
    'Partial migrant':
      'A minority of the population migrates long distances, or most of the population undergoes short-distance migration, nomadic movements, distinct altitudinal migration, etc.',
    Migratory: 'The majority of the population undertakes long-distance migration.',
  },
  habitat: {
    Desert: 'Drylands and other open arid habitats, often sandy with very sparse vegetation.',
    Rock: 'Rocky substrate typically with no or very little vegetation, including rocky outcrops, rocky coastlines, arid stony steppes, rocky mountaintops and mountain slopes.',
    Grassland: 'Open dry to moist grass-dominated landscapes, at all elevations.',
    Shrubland:
      'Low stature bushy habitats, including thornscrub, thorny or arid savanna, caatinga, xerophytic shrubland and coastal scrub.',
    Woodland:
      'Medium stature tree-dominated habitats, including Acacia woodland, riparian woodlands, mangrove forests, forest edges, also more open parkland with scattered taller trees.',
    Forest:
      'Tall tree-dominated vegetation with more or less closed canopy, including palm forest.',
    'Human Modified': 'Urban landscapes, intensive agriculture, gardens.',
    Wetland:
      'Wide range of freshwater aquatic habitats including lakes, marshes, swamps and reedbeds.',
    Riverine: 'Associated with rivers and streams at all elevations.',
    Coastal:
      'Intertidal zones within immediate vicinity of beaches, estuaries, brackish to salty marshes, including mudflats, lagoons, alkaline wetlands, coastal dunes and harbours.',
    Marine:
      'Pelagic, on sea near coasts, including species in the intertidal zone on beaches, and pelagic species nesting near the sea on cliffs, islets and islands.',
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
