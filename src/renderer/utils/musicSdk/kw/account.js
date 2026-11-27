import { httpFetch } from '../../request'
import songList from './songList'

const USER_AGENT = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/60.0.3112.90 Safari/537.36'
const REFERER = 'https://www.kuwo.cn/'
const OFFICIAL_DAILY_PLAYLIST_ID = '1082685104'

const pickCookie = (rawCookie, name) => {
  const match = new RegExp(`${name}=([^;,\\s]+)`).exec(rawCookie ?? '')
  return match?.[1] ?? ''
}

const decode = value => {
  if (typeof value != 'string' || !value) return ''
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

const requestRcmPlaylists = async(account) => {
  const kwToken = pickCookie(account.cookie, 'kw_token')
  const userId = pickCookie(account.cookie, 'userid') || account.uid || '0'
  const sid = pickCookie(account.cookie, 'sid') || ''
  const { body, statusCode } = await httpFetch(`https://wapi.kuwo.cn/api/www/rcm/index/playlist?loginUid=${encodeURIComponent(userId)}&loginSid=${encodeURIComponent(sid)}&pn=1&rn=20`, {
    headers: {
      'User-Agent': USER_AGENT,
      Referer: REFERER,
      csrf: kwToken,
      Cookie: account.cookie,
    },
  }).promise
  if (statusCode != 200 || body.code != 200) return []
  return body.data?.list ?? []
}

const accountApi = {
  source: 'kw',
  name: '酷我音乐',

  async check(account) {
    if (!account?.cookie) return null
    const kwToken = pickCookie(account.cookie, 'kw_token')
    const userId = pickCookie(account.cookie, 'userid') || account.uid
    if (!kwToken || !userId) return null
    try {
      const playlists = await requestRcmPlaylists(account)
      if (!playlists.length) return null
      return {
        ...account,
        uid: String(userId),
        nickname: decode(pickCookie(account.cookie, 'uname3') || pickCookie(account.cookie, 'uname')) || account.nickname,
        avatar: decode(pickCookie(account.cookie, 'pic3') || pickCookie(account.cookie, 'pic')) || account.avatar,
        updatedAt: Date.now(),
      }
    } catch {
      return null
    }
  },

  async logout() {},

  async getDailyRecommend(account) {
    if (!account?.cookie) throw new Error('AUTH_REQUIRED')
    let targetId = OFFICIAL_DAILY_PLAYLIST_ID
    let title = '每日推荐'
    try {
      const playlists = await requestRcmPlaylists(account)
      const daily = playlists.find(item => /每日/.test(item.name ?? '')) ?? playlists[0]
      if (daily?.id) {
        targetId = String(daily.id)
        title = daily.name ? `每日推荐 · ${daily.name}` : '每日推荐'
      }
    } catch {}
    const result = await songList.getListDetail(targetId, 1)
    const list = (result.list ?? []).slice(0, 30)
    if (!list.length) throw new Error('酷我每日推荐为空')
    return { list, total: list.length, updatedAt: Date.now(), title }
  },
}

export default accountApi
