import { accounts, removeAccount, setAccount } from '@renderer/store/account'
import { getAccountApi } from '@renderer/utils/musicSdk/account'

const dailyCache = new Map<LX.OnlineSource, { date: string, data: LX.Account.DailyListInfo }>()

const today = () => new Date().toISOString().slice(0, 10)

export const getAccount = (source: LX.OnlineSource) => accounts[source]

export const saveAccount = (account: LX.Account.Info) => {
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

export const refreshAccount = async(source: LX.OnlineSource) => {
  const account = accounts[source]
  const api = getAccountApi(source)
  if (!account || !api) return null
  const result = await api.check(account)
  if (!result) return null
  setAccount(result)
  return result
}

export const getDailyRecommend = async(source: LX.OnlineSource, force = false): Promise<LX.Account.DailyListInfo> => {
  const account = accounts[source]
  const api = getAccountApi(source)
  if (!account) throw new Error('AUTH_REQUIRED')
  if (!api) throw new Error('SOURCE_NOT_SUPPORTED')

  const date = today()
  const cached = dailyCache.get(source)
  if (!force && cached?.date == date) return cached.data

  const data = await api.getDailyRecommend(account)
  dailyCache.set(source, { date, data })
  return data
}
