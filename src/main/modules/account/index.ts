import { BrowserWindow, session } from 'electron'
import { mainHandle } from '@common/mainIpc'
import { ACCOUNT_EVENT_NAME } from '@common/ipcNames'
import { trustNavigation } from '@main/utils/trustedNavigation'

interface LoginInfo {
  url: string
  /** 判定「已登录」的 Cookie 名 */
  required: string[]
  /** 额外校验（如 userid=0 属于未登录） */
  isLoggedIn?: (cookies: Electron.Cookie[]) => boolean
}

const LOGIN_INFO: Partial<Record<LX.OnlineSource, LoginInfo>> = {
  wy: {
    url: 'https://music.163.com/login',
    required: ['MUSIC_U'],
  },
  kw: {
    // 酷我网页登录成功后写入的是 userid / sid / uname3 / pic3 等，
    // 没有 kw_token（那是接口密码登录才会返回的），所以不能按 kw_token 判断
    url: 'https://www.kuwo.cn/',
    required: ['userid'],
    isLoggedIn(cookies) {
      const userId = cookies.find(c => c.name == 'userid')?.value
      return !!userId && userId != '0'
    },
  },
}

const buildCookie = (cookies: Electron.Cookie[]) => {
  const map = new Map<string, string>()
  for (const cookie of cookies) {
    if (!cookie.name || cookie.value == null) continue
    if (!map.has(cookie.name)) map.set(cookie.name, cookie.value)
  }
  return Array.from(map, ([name, value]) => `${name}=${value}`).join('; ')
}

let browserWindow: Electron.BrowserWindow | null = null

const openLoginWindow = async(source: LX.OnlineSource): Promise<string | null> => {
  const info = LOGIN_INFO[source]
  if (!info) return null

  if (browserWindow && !browserWindow.isDestroyed()) {
    browserWindow.destroy()
    browserWindow = null
  }

  const partition = `persist:lx-account-${source}`
  // 打开前先清掉该音源分区里的旧 Cookie：
  // 退出登录后残留的旧登录态会让窗口一打开就被判定成「已登录」并立刻关闭，
  // 用户看到的现象就是「没弹网页，直接提示登录失败」。
  try {
    await session.fromPartition(partition).clearStorageData({ storages: ['cookies'] })
  } catch {}

  const win = new BrowserWindow({
    width: 1000,
    height: 760,
    title: '登录',
    autoHideMenuBar: true,
    webPreferences: {
      partition,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  // 这里在 await 之后赋值是安全的：登录窗口同一时间只会有一个，旧窗口在上面已经销毁
  // eslint-disable-next-line require-atomic-updates
  browserWindow = win
  // 登录页自身会做脚本跳转（/login → /#/login 等），放行该窗口内的导航，否则页面会白屏
  trustNavigation(win.webContents)
  win.webContents.on('did-create-window', (child) => {
    trustNavigation(child.webContents)
  })
  win.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame) return
    console.log('account login page load failed:', errorCode, errorDescription, validatedURL)
  })

  await win.loadURL(info.url).catch(() => {})

  return new Promise<string | null>((resolve) => {
    let done = false
    let timer: ReturnType<typeof setInterval> | null = null
    let expireTimer: ReturnType<typeof setTimeout> | null = null
    let lastCookie = ''

    const finish = (cookie: string | null) => {
      if (done) return
      done = true
      if (timer) clearInterval(timer)
      timer = null
      if (expireTimer) clearTimeout(expireTimer)
      expireTimer = null
      if (!win.isDestroyed()) win.close()
      if (browserWindow === win) browserWindow = null
      resolve(cookie)
    }

    const check = async() => {
      if (win.isDestroyed()) {
        finish(lastCookie || null)
        return
      }
      try {
        const cookies = await win.webContents.session.cookies.get({})
        lastCookie = buildCookie(cookies)
        const ok = info.isLoggedIn
          ? info.isLoggedIn(cookies)
          : info.required.every(name => cookies.some(c => c.name == name))
        if (ok) finish(lastCookie)
      } catch {}
    }

    timer = setInterval(() => { void check() }, 800)
    void check()

    // 用户手动关闭窗口时，把当前 Cookie 交回上层校验（可能已经登录成功，只是没被及时检测到）
    win.on('closed', () => { finish(lastCookie || null) })
    expireTimer = setTimeout(() => { finish(null) }, 5 * 60 * 1000)
  })
}

export default () => {
  mainHandle<LX.OnlineSource, string | null>(ACCOUNT_EVENT_NAME.open_login, async({ params }) => {
    return openLoginWindow(params)
  })

  // 退出登录时清掉登录窗口分区里的 Cookie，否则再次打开登录窗口会被旧 Cookie 直接判定为已登录
  mainHandle<LX.OnlineSource, boolean>(ACCOUNT_EVENT_NAME.clear_login, async({ params }) => {
    if (!LOGIN_INFO[params]) return false
    await session.fromPartition(`persist:lx-account-${params}`).clearStorageData({ storages: ['cookies'] })
    return true
  })
}
