import type { Cost } from './trips.ts'

// Who paid for what, and who owes whom. Everything is counted in cents, so that nothing gets lost in rounding.

/** Such as '24 euros' or '12.50 euros' */
export const money = (cents: number, currency = 'EUR') =>
  // trailingZeroDisplay is too new for TypeScript's own list of options
  new Intl.NumberFormat('en-GB', { style: 'currency', currency, currencyDisplay: 'name', trailingZeroDisplay: 'stripIfInteger' } as Intl.NumberFormatOptions).format(cents / 100)

/** Just the word, such as 'euros' */
export const unitOf = (currency = 'EUR') => money(4200, currency).replace(/^[\d.,\s]+/, '')

/** '1.234,50' and '1,234.50' are the same amount. Returns cents, or undefined if it isn't an amount. */
export function readAmount(text: string): number | undefined {
  const clean = text.replace(/[\s'’]/g, '')
  if (!/^\d[\d.,]*$/.test(clean)) return
  const [, whole, rest = ''] = clean.match(/^(.*?)(?:[.,](\d{0,2}))?$/)!
  // What is left can only have separators between groups of three
  if (!/^\d+$|^\d{1,3}([.,]\d{3})+$/.test(whole)) return
  return Number(whole.replace(/\D/g, '')) * 100 + Number(rest.padEnd(2, '0'))
}

export const totalOf = (costs: Cost[] = []) => costs.reduce((sum, { cents, settles }) => sum + (settles ? 0 : cents), 0)

/** Who still has to pay whom, with as few payments as a simple rule finds: whoever owes most pays whoever is owed most. */
export function debtsOf(costs: Cost[] = []): { from: string; to: string; cents: number }[] {
  const balance = new Map<string, number>()
  const add = (id: string, cents: number) => balance.set(id, (balance.get(id) ?? 0) + cents)
  for (const { cents, by, for: sharers } of costs) {
    add(by, cents)
    const share = Math.floor(cents / sharers.length)
    // The cents that don't divide go to the first few
    sharers.forEach((id, i) => add(id, -share - (i < cents % sharers.length ? 1 : 0)))
  }
  const left = [...balance].map(([id, cents]) => ({ id, cents }))
  const debts = []
  for (;;) {
    left.sort((a, b) => a.cents - b.cents || a.id.localeCompare(b.id))
    const [from, to] = [left[0], left.at(-1)]
    if (!from || !to || from.cents >= 0) return debts
    const cents = Math.min(-from.cents, to.cents)
    debts.push({ from: from.id, to: to.id, cents })
    from.cents += cents
    to.cents -= cents
  }
}
