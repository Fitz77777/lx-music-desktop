import { accounts, removeAccount, setAccount } from '@renderer/store/account'
import { getAccountApi } from '@renderer/utils/musicSdk/account'
import { clearAccountLogin, openAccountLogin } from '@renderer/utils/ipc'
import { deduplicationList } from '@renderer/utils'
import { toNewMusicInfo } from '@common/utils/tools'
import { markRawList } from '@common/utils/vueTools'

const dailyCache = new Map<LX.OnlineSource, { date: string, data: LX.Account.DailyListInfo }>()

/**
 * 本地时区的日期键（YYYY-MM-DD）。
 * 每日推荐按「用户本地日期」刷新，不能用 toISOString（UTC 日期在 UTC+8 凌晨会差一天）。
 */
export const getDailyDateKey = (date = new Date()) => {
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export const getAccount = (source: LX.OnlineSource) => accounts[source]

export const saveAccount = (account: LX.Account.Info) => {
  // 重新登录 / 换账号后，当日推荐缓存立刻失效，避免看到上一个账号的内容
  dailyCache.delete(account.source)
  setAccount(account)
}

export const logoutAccount = async(source: LX.OnlineSource) => {
  const account = accounts[source]
  const api = getAccountApi(source)
  if (account && api) {
    try {
      await api.logout(account)
    } catch {}
  }
  removeAccount(source)
  dailyCache.delete(source)
}

export interface WebLoginResult {
  status: 'ok' | 'cancelled' | 'failed'
  account?: LX.Account.Info
}

/**
 * 打开登录窗口完成网页登录，校验通过后保存账号。
 * cancelled = 用户主动关掉窗口；failed = 拿到了 Cookie 但校验不通过（不保存无效账号）。
 */
export const loginByWebWindow = async(source: LX.OnlineSource): Promise<WebLoginResult> => {
  const cookie = await openAccountLogin(source)
  if (!cookie) return { status: 'cancelled' }
  const now = Date.now()
  const base: LX.Account.Info = {
    source,
    cookie,
    authType: 'web',
    loginAt: now,
    updatedAt: now,
  }
  const api = getAccountApi(source)
  if (!api) return { status: 'failed' }
  let info: LX.Account.Info | null = null
  try {
    info = await api.check(base)
  } catch {
    info = null
  }
  // 校验不通过说明拿到的 Cookie 无效（常见于分区里残留的旧登录态）：
  // 不保存账号，同时把分区清掉，下一次点登录一定能看到真正的登录页
  if (!info) {
    await clearAccountLogin(source)
    return { status: 'failed' }
  }
  saveAccount(info)
  return { status: 'ok', account: info }
}

/** 校验账号是否仍然有效；返回 null 表示已失效（已同时清掉本地账号） */
export const refreshAccount = async(source: LX.OnlineSource) => {
  const account = accounts[source]
  const api = getAccountApi(source)
  if (!account || !api) return null
  // 网络异常会抛出，交由调用方提示，不能当成「登录已过期」
  const result = await api.check(account)
  if (!result) {
    await logoutAccount(source)
    return null
  }
  setAccount(result)
  return result
}

export const getDailyRecommend = async(source: LX.OnlineSource, force = false): Promise<LX.Account.DailyListInfo> => {
  const account = accounts[source]
  const api = getAccountApi(source)
  if (!account) throw new Error('AUTH_REQUIRED')
  if (!api) throw new Error('SOURCE_NOT_SUPPORTED')

  const date = getDailyDateKey()
  const cached = dailyCache.get(source)
  if (!force && cached?.date == date) return cached.data

  const data = await api.getDailyRecommend(account)
  // 在线列表拿到的是旧版结构（_types 等），要转成新的 MusicInfo，
  // 否则列表渲染时读 meta._qualitys 会报错、整页显示为空
  // 与歌单 / 排行榜列表保持一致：markRaw，避免整份列表被 Vue 深度代理（也方便后续传给 IPC）
  const list = markRawList(deduplicationList(data.list.map(m => toNewMusicInfo(m)) as LX.Music.MusicInfoOnline[]))
  const result = { ...data, list, total: list.length }
  dailyCache.set(source, { date, data: result })
  return result
}
