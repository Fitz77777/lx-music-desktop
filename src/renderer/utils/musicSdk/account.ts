import wyAccount from './wy/account'
import kwAccount from './kw/account'

export const accountApis: Partial<Record<LX.OnlineSource, LX.Account.Api>> = {
  wy: wyAccount as LX.Account.Api,
  kw: kwAccount as LX.Account.Api,
}

export const supportedAccountSources: LX.OnlineSource[] = ['wy', 'kw']

export const getAccountApi = (source: LX.OnlineSource) => accountApis[source]
