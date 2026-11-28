// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="../../common/types/account.d.ts" />
import { reactive } from '@common/utils/vueTools'

const STORAGE_KEY = 'lx_music_accounts_v1'

const readAccounts = (): Partial<Record<LX.OnlineSource, LX.Account.Info>> => {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const data = JSON.parse(raw) as Partial<Record<LX.OnlineSource, LX.Account.Info>>
    return data && typeof data == 'object' ? data : {}
  } catch {
    return {}
  }
}

export const accounts = reactive<Partial<Record<LX.OnlineSource, LX.Account.Info>>>(readAccounts())

const persist = () => {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(accounts))
  } catch {}
}

export const setAccount = (account: LX.Account.Info) => {
  accounts[account.source] = account
  persist()
}

export const removeAccount = (source: LX.OnlineSource) => {
  if (!accounts[source]) return
  Reflect.deleteProperty(accounts, source)
  persist()
}
