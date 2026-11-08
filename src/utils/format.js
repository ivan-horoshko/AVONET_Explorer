/**
 * @param {number|null|undefined} value
 * @param {string} unit  e.g. 'mm', 'g', 'km²'
 * @param {number} [digits=1]
 */
export function withUnit(value, unit, digits = 1) {
  if (value == null || Number.isNaN(value)) return '—'
  return `${value.toLocaleString('en-GB', { maximumFractionDigits: digits })} ${unit}`.trim()
}
