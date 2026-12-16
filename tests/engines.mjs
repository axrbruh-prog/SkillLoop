import { chromium, firefox, webkit } from 'playwright'
import { AxeBuilder } from '@axe-core/playwright'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'
const root = 'http://127.0.0.1:5399'
const server = spawn(process.execPath, ['server.mjs', '--production', '--test-db'], {
  env: {
    ...process.env,
    PORT: '5399',
    HOST: '127.0.0.1',
    APP_ORIGIN: '',
    TRUSTED_PROXY: '',
    NODE_ENV: 'test',
    GOOGLE_CLIENT_ID: '',
    GOOGLE_CLIENT_SECRET: '',
  },
  stdio: ['ignore', 'pipe', 'inherit'],
})
let failures = 0
try {
  await once(server.stdout, 'data')
  for (const [name, engine, width, height] of [
    ['chrome', chromium, 1440, 900],
    ['firefox', firefox, 820, 1180],
    ['webkit', webkit, 390, 844],
  ]) {
    let browser
    try {
      browser = await engine.launch(engine === chromium ? { executablePath: process.env.TEST_BROWSER } : {})
      const context = await browser.newContext({ viewport: { width, height }, hasTouch: width === 390 })
      const page = await context.newPage()
      const errors = []
      page.on('pageerror', (e) => errors.push(e.message))
      page.setDefaultTimeout(8000)
      const button = (name) => page.getByRole('button', { name, exact: typeof name === 'string' })
      const click = (name) => button(name).click()
      const field = page.getByRole('searchbox')
      const check = async (label, audit = false) => {
        await page.waitForTimeout(550)
        await page.screenshot({
          path: '.local/v2/' + name + '-' + label + '.png',
          fullPage: label !== 'market',
        })
        assert.ok(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          label + ' overflow',
        )
        if (audit && engine === chromium) {
          const { violations } = await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
            .analyze()
          for (const v of violations)
            console.log(label, v.id, v.nodes.length, v.nodes[0].target, v.nodes[0].failureSummary)
          if (violations.length) failures++
        }
      }
      await page.goto(root)
      await button('Sign in').waitFor()
      assert.ok(await button('Continue with Google').isDisabled())
      await check('entry', true)
      await click('Use dark theme')
      await page.reload()
      await button('Use light theme').waitFor()
      await check('dark', true)
      await page.getByText('Explore demo').click()
      await click(/Zara Malik/)
      await page.locator('.grid').waitFor()
      await check('market', true)
      assert.equal(
        await page
          .locator('.peer .who .portrait')
          .first()
          .evaluate((el) => getComputedStyle(el, '::before').content.replaceAll('"', '')),
        'AR',
      )
      await field.fill('Pyhton')
      await field.press('ArrowDown')
      await field.press('Enter')
      assert.equal(await field.inputValue(), 'Teaches Python Programming')
      assert.equal(await page.locator('.peer').count(), 4)
      await page.getByLabel('Search in', { exact: true }).selectOption('learn')
      await page.getByText('No students found').waitFor()
      await field.fill('Python')
      await field.press('Escape')
      assert.equal(await page.locator('.peer').count(), 3)
      await click('Remove Wants to learn')
      await field.fill('Students teaching Python who want Graphic Design')
      await field.press('Enter')
      assert.deepEqual(await page.locator('.peer h3').allTextContents(), ['Ali Raza'])
      assert.equal(await page.locator('.facts mark').count(), 2)
      await check('query', true)
      await page.locator('nav a[href="#radar"]').click()
      await page.locator('.network').waitFor()
      // Read both layers in one frame, including during the page entrance transition.
      const [rings, map] = await page.evaluate(() =>
        ['.orbits', '.network'].map(selector => document.querySelector(selector).getBoundingClientRect().toJSON())
      )
      for (const key of ['width', 'height', 'x', 'y']) {
        assert.ok(Math.abs(rings[key]-map[key])<1, 'Misaligned rings: '+key+' '+rings[key]+' vs '+map[key])
      }
      await field.fill('Students teaching Python who want Graphic Design')
      await field.press('Enter')
      assert.equal(await page.locator('.pin').count(), 1)
      await click('Reset')
      await page.getByLabel('Minimum compatibility').selectOption('100')
      assert.equal(await page.locator('.pin').count(), 1)
      await click('Remove At least 100%')
      await click('Reciprocal')
      assert.equal(await page.locator('.pin').count(), 2)
      await click('Reset')
      assert.equal(await page.locator('.pin').count(), width === 390 ? 6 : 18)
      await button('Select Sami Khan').focus()
      await page.keyboard.press('Enter')
      await page.locator('aside h2').getByText('Sami Khan').waitFor()
      await check('radar', true)
      await page.locator('.network').focus()
      await page.keyboard.press('=')
      assert.equal(await page.locator('.zoom output').textContent(), '150%')
      await page.keyboard.press('0')
      assert.equal(await page.locator('.zoom output').textContent(), '100%')
      await page.waitForTimeout(400)
      const timing = await page.evaluate(
        () =>
          new Promise((resolve) => {
            let prev = performance.now(),
              frames = []
            function loop(t) {
              frames.push(t - prev)
              prev = t
              if (frames.length === 60) resolve(frames.sort((a, b) => a - b)[56])
              else requestAnimationFrame(loop)
            }
            requestAnimationFrame(loop)
          }),
      )
      console.log(name, '60 frames, p95 interval', Math.round(timing), 'ms')
      await click('Pause motion')
      assert.equal(await page.locator('animateMotion').count(), 0)
      await click('Resume motion')
      await click('Skill circles')
      await check('circle', true)
      assert.equal(await page.locator('.triangle .flow').count(), 3)
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.waitForFunction(() => !document.querySelector('animateMotion'))
      await click('Show radar')
      await click('Show list')
      assert.equal(await page.locator('.nodeList button').count(), 31)
      await click(/^Ali Raza.*100%/)
      await click('Propose swap')
      await check('studio', true)
      await page.keyboard.press('Escape')
      for (const section of ['profile', 'exchanges', 'passport']) {
        await page.locator('nav a[href="#' + section + '"]').click()
        await check(section, true)
      }
      if (engine === chromium) {
        for (const w of [320, 375, 768, 1024, 1280]) {
          await page.setViewportSize({ width: w, height: w === 1024 ? 768 : 860 })
          for (const section of ['discover', 'radar', 'profile']) {
            await page.locator('nav a[href="#' + section + '"]').click()
            await page.waitForTimeout(350)
            assert.ok(
              await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
              section + ' overflow at ' + w,
            )
          }
        }
      }
      assert.deepEqual(errors, [])
      console.log('PASS', name, width, height)
    } catch (e) {
      failures++
      console.error(name, e.message)
    } finally {
      await browser?.close()
    }
  }
} finally {
  server.kill()
}
assert.equal(failures, 0)
