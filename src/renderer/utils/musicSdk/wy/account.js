import { httpFetch } from '../../request'
import musicDetailApi from './musicDetail'

const USER_AGENT = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/60.0.3112.90 Safari/537.36'

export const normalizeCookie = raw => {
  let cookie = (raw ?? '').trim()
  if (!cookie) return ''
  if (/^cookie\s*:/i.test(cookie)) cookie = cookie.replace(/^cookie\s*:/i, '').trim()
  if (!/MUSIC_U=/.test(cookie)) cookie = `MUSIC_U=${cookie}`
  return cookie
}

const requestAccountInfo = async cookie => {
  const { body, statusCode } = await httpFetch('https://music.163.com/api/nuser/account/get', {
    headers: {
      'User-Agent': USER_AGENT,
      Cookie: normalizeCookie(cookie),
    },
  }).promise
  if (statusCode != 200 || body.code != 200) throw new Error('网易云账号信息获取失败')
  if (!body.account) return null
  return {
    uid: String(body.account.id ?? body.profile?.userId ?? ''),
    nickname: body.profile?.nickname ?? '',
    avatar: body.profile?.avatarUrl ?? '',
  }
}

const accountApi = {
  source: 'wy',
  name: '网易云音乐',

  async check(account) {
    try {
      const info = await requestAccountInfo(account.cookie)
      if (!info) return null
      return { ...account, ...info, updatedAt: Date.now() }
    } catch {
      return null
    }
  },

  async logout(account) {
    try {
      await httpFetch('https://music.163.com/api/logout', {
        method: 'post',
        headers: {
          'User-Agent': USER_AGENT,
          Cookie: normalizeCookie(account.cookie),
        },
        form: {},
      }).promise
    } catch {}
  },

  async getDailyRecommend(account) {
    if (!account?.cookie) throw new Error('AUTH_REQUIRED')
    const { body, statusCode } = await httpFetch('https://music.163.com/api/v3/discovery/recommend/songs', {
      method: 'post',
      headers: {
        'User-Agent': USER_AGENT,
        Cookie: normalizeCookie(account.cookie),
      },
      form: {},
    }).promise
    if (statusCode != 200 || body.code != 200) throw new Error('网易云每日推荐获取失败')
    const raw = body.data?.dailySongs ?? body.recommend ?? []
    if (!raw.length) throw new Error('网易云每日推荐为空')
    const { list } = await musicDetailApi.getList(raw.map(item => item.id))
    return {
      list,
      total: list.length,
      updatedAt: Date.now(),
      title: '每日推荐',
    }
  },
}

export default accountApi
