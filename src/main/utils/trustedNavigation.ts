/**
 * 标记「可信窗口」：允许该窗口内的页面自由跳转。
 *
 * 主窗口在打包环境会拦截 `will-navigate` 里不在白名单中的地址（避免应用内被导航到任意网页），
 * 但第三方账号登录页（网易云 / 酷我）自身会做脚本跳转（如 `/login` → `/#/login`），
 * 被拦截后页面会停在只解析到 `<head>` 的状态，表现为白屏。
 * 所以登录窗口创建后显式标记为可信，跳过这层限制。
 */
const trustedIds = new Set<number>()

export const trustNavigation = (contents: Electron.WebContents) => {
  trustedIds.add(contents.id)
  contents.once('destroyed', () => { trustedIds.delete(contents.id) })
}

export const isNavigationTrusted = (contents: Electron.WebContents) => trustedIds.has(contents.id)
