import { app } from 'electron'
import { autoUpdater } from 'electron-updater'
import { log, isWin, compareVer } from '@common/utils'
import { mainOn } from '@common/mainIpc'
import { isExistWindow, sendEvent } from './index'
import { WIN_MAIN_RENDERER_EVENT_NAME } from '@common/ipcNames'

autoUpdater.logger = log
autoUpdater.autoDownload = false
// autoUpdater.forceDevUpdateConfig = true
// autoUpdater.autoDownload = false

// let isFirstCheckedUpdate = true

log.info('App starting...')


// -------------------------------------------------------------------
// Open a window that displays the version
//
// THIS SECTION IS NOT REQUIRED
//
// This isn't required for auto-updates to work, but it's easier
// for the app to show a window than to have to click "About" to see
// that updates are working.
// -------------------------------------------------------------------
// let win

function sendStatusToWindow(text: string) {
  log.info(text)
  // ipcMain.send('message', text)
}


// -------------------------------------------------------------------
// Auto updates
//
// For details about these events, see the Wiki:
// https://github.com/electron-userland/electron-builder/wiki/Auto-Update#events
//
// The app doesn't need to listen to any events except `update-downloaded`
//
// Uncomment any of the below events to listen for them.  Also,
// look in the previous section to see them being used.
// -------------------------------------------------------------------
// autoUpdater.on('checking-for-update', () => {
// })
// autoUpdater.on('update-available', (ev, info) => {
// })
// autoUpdater.on('update-not-available', (ev, info) => {
// })
// autoUpdater.on('error', (ev, err) => {
// })
// autoUpdater.on('download-progress', (ev, progressObj) => {
// })
// autoUpdater.on('update-downloaded', (ev, info) => {
//   // Wait 5 seconds, then quit and install
//   // In your application, you don't need to wait 5 seconds.
//   // You could call autoUpdater.quitAndInstall(); immediately
//   // setTimeout(function() {
//   // autoUpdater.quitAndInstall()
//   // }, 5000)

// })

interface WaitEvent {
  type: string
  info: any
}

// let waitEvent: WaitEvent[] = []
// 准备下载前会重新 checkForUpdates，这期间的 update-not-available 不应该回传给界面，
// 否则「发现新版本」面板会被切成「已是最新版本」，和刚点的「下载更新」自相矛盾
let isPreparingDownload = false

const sendUpdateError = (message: string) => {
  handleSendEvent({ type: WIN_MAIN_RENDERER_EVENT_NAME.update_error, info: message })
}

const handleSendEvent = (action: WaitEvent) => {
  if (isExistWindow()) {
    setTimeout(() => { // 延迟发送事件，过早发送可能渲染进程还没启动完成
      sendEvent(action.type, action.info)
    }, 1000)
  }
}

export default () => {
  autoUpdater.on('checking-for-update', () => {
    sendStatusToWindow('Checking for update...')
  })
  autoUpdater.on('update-available', info => {
    sendStatusToWindow('Update available.')
    handleSendEvent({ type: WIN_MAIN_RENDERER_EVENT_NAME.update_available, info })
  })
  autoUpdater.on('update-not-available', info => {
    sendStatusToWindow('Update not available.')
    if (isPreparingDownload) return
    handleSendEvent({ type: WIN_MAIN_RENDERER_EVENT_NAME.update_not_available, info })
  })
  autoUpdater.on('error', err => {
    // 把真实错误带上，便于在「设置 → 其他 → 日志」里定位（之前只记一句 Error in auto-updater.）
    sendStatusToWindow(`Error in auto-updater. ${err.message}`)
    handleSendEvent({ type: WIN_MAIN_RENDERER_EVENT_NAME.update_error, info: err.message })
  })
  autoUpdater.on('download-progress', progressObj => {
    let log_message = `Download speed: ${progressObj.bytesPerSecond}`
    log_message = `${log_message} - Downloaded ${progressObj.percent}%`
    log_message = `${log_message} (progressObj.transferred/${progressObj.total})`
    sendStatusToWindow(log_message)
    handleSendEvent({ type: WIN_MAIN_RENDERER_EVENT_NAME.update_progress, info: progressObj })
  })
  autoUpdater.on('update-downloaded', info => {
    sendStatusToWindow('Update downloaded.')
    handleSendEvent({ type: WIN_MAIN_RENDERER_EVENT_NAME.update_downloaded, info })
  })

  mainOn(WIN_MAIN_RENDERER_EVENT_NAME.update_check, () => {
    console.log('check')
    checkUpdate()
  })

  mainOn(WIN_MAIN_RENDERER_EVENT_NAME.update_download_update, () => {
    void downloadUpdate()
  })

  mainOn(WIN_MAIN_RENDERER_EVENT_NAME.quit_update, () => {
    global.lx.isSkipTrayQuit = true

    setTimeout(() => {
      autoUpdater.quitAndInstall(true, true)
    }, 1000)
  })
}

/**
 * 点击「下载更新」时先重新检查一次更新。
 *
 * 应用内版本检查读的是 release 分支的 publish/version.json，它可能比 GitHub Release
 * 更早看到新版本（发布窗口内 / 发布包还没上传完）；而 electron-updater 只在启动时
 * checkForUpdates 过一次，此时手里没有可用的 update info，直接 downloadUpdate()
 * 会以「Please check update first」失败——表现就是进度一闪而过、按钮又变回可用。
 */
const downloadUpdate = async() => {
  if (!autoUpdater.isUpdaterActive()) {
    sendUpdateError('当前版本不支持自动更新（需要安装版 / AppImage）')
    return
  }
  const autoDownload = autoUpdater.autoDownload
  isPreparingDownload = true
  try {
    autoUpdater.autoDownload = false
    const result = await autoUpdater.checkForUpdates()
    if (!result?.updateInfo || compareVer(app.getVersion(), result.updateInfo.version) != -1) {
      sendUpdateError('没有拿到可下载的更新信息，可能新版本还在发布中')
      return
    }
    await autoUpdater.downloadUpdate()
  } catch (err) {
    sendUpdateError(err instanceof Error ? err.message : String(err))
  } finally {
    isPreparingDownload = false
    autoUpdater.autoDownload = autoDownload
  }
}

const checkUpdate = () => {
  // if (!isFirstCheckedUpdate) {
  //   if (waitEvent.length) {
  //     waitEvent.forEach((event, index) => {
  //       setTimeout(() => { // 延迟发送事件，过早发送可能渲染进程还没启动完成
  //         sendEvent(event.type, event.info)
  //       }, 2000 * (index + 1))
  //     })
  //     waitEvent = []
  //   }
  //   return
  // }
  // isFirstCheckedUpdate = false

  // 绿色版 / 便携版无法自动安装更新，界面会引导手动下载，这里不再向 updater 发检查
  if (global.envParams.isPortable) return
  // 由于集合安装包中不包含win arm版，这将会导致arm版更新失败
  if (isWin && process.arch.includes('arm')) {
    handleSendEvent({ type: WIN_MAIN_RENDERER_EVENT_NAME.update_error, info: 'failed' })
  } else {
    autoUpdater.autoDownload = global.lx.appSetting['common.tryAutoUpdate']
    void autoUpdater.checkForUpdates()
  }
}
