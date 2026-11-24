/**
 * @param {number|null|undefined} value
 * @param {string} unit  e.g. 'mm', 'g', 'km²'
 * @param {number} [digits=1]
 */
export function withUnit(value, unit, digits = 1) {
  if (value == null || Number.isNaN(value)) return '—'
  return `${value.toLocaleString('en-GB', { maximumFractionDigits: digits })} ${unit}`.trim()
}

/**
 * Traits that can be coloured on the map. `log`: very skewed, so histograms use a log10 axis.
 * @type {{key: string, label: string, short: string, unit: string, log?: boolean}[]}
 */
export const TRAITS = [
  { key: 'handWingIndex', label: 'Hand-wing index', short: 'HWI', unit: '' },
  { key: 'mass', label: 'Body mass', short: 'Mass', unit: 'g', log: true },
  { key: 'wingLength', label: 'Wing length', short: 'Wing', unit: 'mm' },
  { key: 'tailLength', label: 'Tail length', short: 'Tail', unit: 'mm' },
  { key: 'tarsusLength', label: 'Tarsus length', short: 'Tarsus', unit: 'mm' },
  { key: 'beakLengthCulmen', label: 'Beak length (culmen)', short: 'Beak', unit: 'mm' },
  { key: 'beakLengthNares', label: 'Beak length (nares)', short: 'Beak n.', unit: 'mm' },
  { key: 'beakWidth', label: 'Beak width', short: 'Beak w.', unit: 'mm' },
  { key: 'beakDepth', label: 'Beak depth', short: 'Beak d.', unit: 'mm' },
  { key: 'secondary1', label: 'Secondary length', short: 'Second.', unit: 'mm' },
  { key: 'kippsDistance', label: "Kipp's distance", short: 'Kipp', unit: 'mm' },
]

/** @param {string} key */
export const traitByKey = (key) => TRAITS.find((t) => t.key === key) ?? TRAITS[0]

/** Short number for legends, axes and stats. */
export function fmt(value) {
  if (value == null || Number.isNaN(value)) return '—'
  const a = Math.abs(value)
  const digits = a >= 100 ? 0 : 1
  return value.toLocaleString('en-GB', { maximumFractionDigits: digits })
}
