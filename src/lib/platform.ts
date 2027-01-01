// What differs between a browser tab and the desktop app.

/** True inside the Tauri desktop shell. */
export function isDesktop(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

/** Hand the user a text file. False when they changed their mind. */
export async function saveFile(name: string, contents: string, extension: string): Promise<boolean> {
  if (isDesktop()) {
    const [{ save }, { invoke }] = await Promise.all([import('@tauri-apps/plugin-dialog'), import('@tauri-apps/api/core')])
    const path = await save({ defaultPath: name, filters: [{ name: extension, extensions: [extension] }] })
    if (!path) return false
    await invoke('save_text', { path, contents })
    return true
  }
  const url = URL.createObjectURL(new Blob([contents], { type: 'text/plain;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return true
}
