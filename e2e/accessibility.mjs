import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const axePath = fileURLToPath(new URL('../node_modules/axe-core/axe.min.js', import.meta.url))
let axeSource = null

/**
 * Runs axe-core (WCAG 2.0/2.1 A and AA rules, which include colour contrast,
 * labels and ARIA use) on the page as it is now. Returns the violations as
 * short strings. The script is evaluated through the devtools protocol, which
 * the page's Content Security Policy does not apply to.
 */
export async function axeViolations(page) {
  axeSource ??= await readFile(axePath, 'utf8')
  await page.evaluate(axeSource)
  return page.evaluate(async () => {
    const result = await globalThis.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } })
    return result.violations.map((violation) => `${violation.id} (${violation.nodes.length}): ${violation.nodes[0].target.join(' ')}`)
  })
}

/** True when the page is wider than the window, i.e. a horizontal scroll bar would show. */
export const hasHorizontalScroll = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
