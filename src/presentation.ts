// Preserve the arithmetic receipt, including the exact unrounded string in JSON.
import type { Calculation } from './types.ts'
export function quantity(value: string, unit: string) {
  return value
    .split(' → ')
    .map((n) => {
      if (['$', '€', '£', '₹'].includes(unit))
        return n.startsWith('-') ? '-' + unit + n.slice(1) : unit + n
      return n + (unit && unit !== '%' ? ' ' : '') + unit
    })
    .join(' → ')
}
export function equation(c: Calculation) {
  const exact = quantity(c.result, c.unit)
  const rounded = quantity(c.rounded, c.unit)
  return c.expression + ' = ' + exact + (exact === rounded ? '' : '  ≈  ' + rounded)
}
