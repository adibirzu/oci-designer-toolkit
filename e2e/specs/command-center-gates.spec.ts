import { test, expect, type Locator, type Page } from '@playwright/test'

test.describe.configure({ retries: 0 })

const viewports = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'mobile', width: 390, height: 844 },
]

async function bounds(panel: Locator, page: Page, checkViewportWidth = true) {
  const box = await panel.boundingBox()
  const viewport = page.viewportSize()
  const containerBox = await page.locator('.ocd-designer-view').boundingBox()
  expect(box).not.toBeNull()
  expect(viewport).not.toBeNull()
  expect(containerBox).not.toBeNull()
  expect(box!.width).toBeGreaterThan(0)
  expect(box!.height).toBeGreaterThan(0)
  expect(box!.x).toBeGreaterThanOrEqual(containerBox!.x - 1)
  expect(box!.y).toBeGreaterThanOrEqual(containerBox!.y - 1)
  expect(box!.y + box!.height).toBeLessThanOrEqual(viewport!.height + 1)
  if (checkViewportWidth) {
    expect(box!.x).toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width).toBeLessThanOrEqual(viewport!.width + 1)
    expect(box!.x + box!.width).toBeLessThanOrEqual(containerBox!.x + containerBox!.width + 1)
  }
  return { ...box!, relX: box!.x - containerBox!.x, relY: box!.y - containerBox!.y }
}

async function noOverlap(a: Locator, b: Locator) {
  const first = await a.boundingBox()
  const second = await b.boundingBox()
  expect(first).not.toBeNull()
  expect(second).not.toBeNull()
  expect(first!.x + first!.width <= second!.x || second!.x + second!.width <= first!.x ||
    first!.y + first!.height <= second!.y || second!.y + second!.height <= first!.y).toBe(true)
}

async function dragTo(page: Page, panel: Locator, x: number, y: number) {
  const handle = panel.locator('[title="Drag shortcuts"]')
  const box = await handle.boundingBox()
  expect(box).not.toBeNull()
  await page.mouse.move(box!.x + 10, box!.y + box!.height / 2)
  await page.mouse.down()
  await page.mouse.move(x, y, { steps: 8 })
  await page.mouse.up()
}

// Capture the same JSON a user saves, without writing a file or exposing React internals.
async function saveDesign(page: Page): Promise<any> {
  await page.evaluate(() => { (window as any).__savedDesign = undefined })
  await page.locator('.ocd-console-main-menu > li').filter({ has: page.locator(':scope > a', { hasText: /^File$/ }) }).hover()
  await page.locator('.ocd-console-main-menu a').filter({ hasText: /^Save As$/ }).click()
  await expect.poll(() => page.evaluate(() => (window as any).__savedDesign)).toBeTruthy()
  return page.evaluate(() => JSON.parse((window as any).__savedDesign))
}

for (const viewport of viewports) {
  test.describe(viewport.name, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } })

    const checkViewportWidth = viewport.name === 'desktop'

    test('first screen exposes keyboard controls and keeps the panel within the viewport', async ({ page }) => {
      await page.goto('/')
      const panel = page.getByRole('region', { name: 'Architecture command center' })
      await expect(panel).toBeVisible()
      await bounds(panel, page, checkViewportWidth)
      const collapse = panel.getByRole('button', { name: 'Collapse shortcuts' })
      const action = panel.getByRole('button', { name: 'Build from Landing Zone' })
      await expect(action).toBeVisible()
      await noOverlap(collapse, action)
      await collapse.focus()
      await expect(collapse).toBeFocused()
      await page.keyboard.press('Space')
      const expand = panel.getByRole('button', { name: 'Expand shortcuts' })
      await expect(expand).toBeFocused()
      await expect(action).toBeHidden()
      await bounds(panel, page, checkViewportWidth)
      await page.keyboard.press('Enter')
      await expect(action).toBeVisible()
      await collapse.focus()
      await page.keyboard.press('Tab')
      await expect(action).toBeFocused()
    })

    test('dragging, collapsing and resetting preserve the populated design', async ({ page }) => {
      await page.addInitScript(() => {
        (window as any).showSaveFilePicker = async () => ({
          createWritable: async () => ({
            write: async (contents: string) => { (window as any).__savedDesign = contents },
            close: async () => {},
          }),
        })
      })
      await page.goto('/')
      const panel = page.getByRole('region', { name: 'Architecture command center' })
      await panel.getByRole('button', { name: 'Use Template' }).click()
      await page.getByRole('button', { name: 'Use template: Hub-and-Spoke Network' }).click()
      await expect(panel).toContainText('Architecture shortcuts')
      await expect(page.locator('.ocd-designer-resource').first()).toBeVisible()
      const before = await saveDesign(page)
      expect(before.view.pages.some((p: any) => p.coords.length > 0)).toBe(true)
      const initial = await bounds(panel, page, checkViewportWidth)
      await dragTo(page, panel, viewport.width - 1, viewport.height - 1)
      const moved = await bounds(panel, page, checkViewportWidth)
      expect(Math.abs(moved.relX - initial.relX) + Math.abs(moved.relY - initial.relY)).toBeGreaterThan(5)
      const reset = panel.getByRole('button', { name: 'Reset shortcut position' })
      const collapse = panel.getByRole('button', { name: 'Collapse shortcuts' })
      await noOverlap(reset, collapse)
      await collapse.click()
      await bounds(panel, page, checkViewportWidth)
      await expect(panel.getByRole('button', { name: 'Expand shortcuts' })).toBeVisible()
      await panel.getByRole('button', { name: 'Expand shortcuts' }).click()
      await bounds(panel, page, checkViewportWidth)
      await reset.click()
      await expect(reset).toHaveCount(0)
      const restored = await bounds(panel, page, checkViewportWidth)
      expect(restored.relX).toBeCloseTo(initial.relX, 0)
      expect(restored.relY).toBeCloseTo(initial.relY, 0)
      const after = await saveDesign(page)
      expect(after.view.pages.map((p: any) => p.coords)).toEqual(before.view.pages.map((p: any) => p.coords))
      expect(after).toEqual(before)
    })
  })
}
