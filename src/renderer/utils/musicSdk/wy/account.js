import { httpFetch } from '../../request'
import musicDetailApi from './musicDetail'
import { clearAccountLogin } from '../../ipc'

const USER_AGENT = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/60.0.3112.90 Safari/537.36'

export const normalizeCookie = raw => {
  let cookie = (raw ?? '').trim()
  if (!cookie) return ''
  if (/^cookie\s*:/i.test(cookie)) cookie = cookie.replace(/^cookie\s*:/i, '').trim()
  if (!/MUSIC_U=/.test(cookie)) cookie = `MUSIC_U=${cookie}`
  return cookie
}

/** 网易云表示「需要登录 / 登录已失效」的业务码 */
const isAuthRequiredCode = code => code == 301 || code == -462

const requestAccountInfo = async cookie => {
  const { body, statusCode } = await httpFetch('https://music.163.com/api/nuser/account/get', {
    headers: {
      'User-Agent': USER_AGENT,
      Cookie: normalizeCookie(cookie),
    },
  }).promise
  if (statusCode != 200) throw new Error('网易云账号信息获取失败')
  if (isAuthRequiredCode(body.code)) throw new Error('AUTH_REQUIRED')
  if (body.code != 200) throw new Error(body.message ?? '网易云账号信息获取失败')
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
    } catch (err) {
      // 只有服务端明确说没登录才算失效；网络异常继续抛给调用方，
      // 否则一次临时断网就会把本地账号清掉
      if (err instanceof Error && err.message == 'AUTH_REQUIRED') return null
      throw err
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
    // 清掉登录窗口分区里的 Cookie，否则下次打开登录窗口会直接带着旧登录态
    await clearAccountLogin('wy')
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
