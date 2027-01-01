// Desktop-only E2E: the library in SQLite. Runs against the built Tauri binary via tauri-driver (see wdio.conf.ts).
// WDIO provides the `browser`, `$`, `expect`, `describe`, `it` globals.

describe('LactateLab desktop, SQLite library', () => {
  it('saves tests, and still has them after a reload', async () => {
    await $('a[href="#/library"]').click()
    await $('button*=Add made-up examples').click()
    await expect($('button[aria-label^="Open Example rider"]')).toBeExisting()
    await browser.refresh()
    await expect($('button[aria-label^="Open Example rider"]')).toBeExisting()
  })
})
