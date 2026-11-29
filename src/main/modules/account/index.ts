import { BrowserWindow } from 'electron'
import { mainHandle } from '@common/mainIpc'
import { ACCOUNT_EVENT_NAME } from '@common/ipcNames'
import { trustNavigation } from '@main/utils/trustedNavigation'

interface LoginInfo {
  url: string
  required: string[]
}

const LOGIN_INFO: Partial<Record<LX.OnlineSource, LoginInfo>> = {
  wy: {
    url: 'https://music.163.com/login',
    required: ['MUSIC_U'],
  },
  kw: {
    url: 'https://www.kuwo.cn/',
    required: ['kw_token', 'userid'],
  },
}

let browserWindow: Electron.BrowserWindow | null = null

const openLoginWindow = async(source: LX.OnlineSource): Promise<string | null> => {
  const info = LOGIN_INFO[source]
  if (!info) return null

  if (browserWindow && !browserWindow.isDestroyed()) {
    browserWindow.destroy()
    browserWindow = null
  }

  browserWindow = new BrowserWindow({
    width: 1000,
    height: 760,
    title: '登录',
    autoHideMenuBar: true,
    webPreferences: {
      partition: `persist:lx-account-${source}`,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  const win = browserWindow
  // 登录页自身会做脚本跳转（/login → /#/login），放行该窗口内的导航，否则页面会白屏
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

    const finish = (cookie: string | null) => {
      if (done) return
      done = true
      if (timer) clearInterval(timer)
      timer = null
      if (win && !win.isDestroyed()) win.close()
      if (browserWindow === win) browserWindow = null
      resolve(cookie)
    }

    const check = async() => {
      if (!win || win.isDestroyed()) {
        finish(null)
        return
      }
      try {
        const cookies = await win.webContents.session.cookies.get({})
        const names = new Set(cookies.map(c => c.name))
        if (info.required.every(name => names.has(name))) {
          finish(cookies.map(c => `${c.name}=${c.value}`).join('; '))
        }
      } catch {}
    }

    timer = setInterval(() => { void check() }, 1000)
    void check()

    win.on('closed', () => { finish(null) })
    setTimeout(() => { finish(null) }, 5 * 60 * 1000)
  })
}

export default () => {
  mainHandle<LX.OnlineSource, string | null>(ACCOUNT_EVENT_NAME.open_login, async({ params }) => {
    return openLoginWindow(params)
  })
}
