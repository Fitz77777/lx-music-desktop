import { httpFetch } from '../../request'
import { formatPlayTime, decodeName } from '../../index'
import { formatSinger } from './util'
import { clearAccountLogin } from '../../ipc'

const USER_AGENT = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/60.0.3112.90 Safari/537.36'
const REFERER = 'https://www.kuwo.cn/'
// 酷我 web 端的 rcm/index/playlist 只是「热门歌单」，不区分登录；
// 真正按个人收听喜好生成的每日推荐在 App 的 openapi 里，靠 loginUid 识别账号。
const DAILY_RECOMMEND_URL = 'https://wapi.kuwo.cn/openapi/v1/recommend/daily/main'
const DAILY_RECOMMEND_APP_VERSION = '11.3.8.0'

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

const DAILY_QUALITY_TYPES = {
  128: '128k',
  320: '320k',
  2000: 'flac',
  4000: 'flac24bit',
}

const buildDailyRecommendUrl = (uid, sid) => {
  // 参数照抄 App 的每日推荐接口；实测只有 loginUid 影响推荐结果，
  // 其余只是 App 的渠道 / 设备信息，缺失也能正常返回
  const params = {
    source: `kwplayer_ar_${DAILY_RECOMMEND_APP_VERSION}`,
    loginUid: uid,
    loginSid: sid,
    sid,
    prod: 'kwplayer_ar',
    platform: 'ar',
    uid: '0',
    corp: 'kuwo',
    approval: '',
    q36: '',
    vipver: DAILY_RECOMMEND_APP_VERSION,
    newver: '3',
    allpay: '0',
    notrace: '0',
    oaid: '',
    type: 'rcm_discover',
    tab: '1',
    apiv: '4',
  }
  return `${DAILY_RECOMMEND_URL}?${Object.keys(params).map(key => `${key}=${encodeURIComponent(params[key])}`).join('&')}`
}

const filterDailyMusic = (item) => {
  const typeMap = {}
  for (const rawInfo of String(item.n_minfo ?? item.minfo ?? '').split(';')) {
    const info = /level:(\w+),bitrate:(\d+),format:(\w+),size:([\w.]+)/.exec(rawInfo)
    if (!info) continue
    const type = DAILY_QUALITY_TYPES[info[2]]
    if (!type) continue
    typeMap[type] = { type, size: info[4].toLocaleUpperCase() }
  }
  const types = ['128k', '320k', 'flac', 'flac24bit'].filter(type => typeMap[type]).map(type => typeMap[type])
  const _types = {}
  for (const type of types) _types[type.type] = { size: type.size }

  return {
    singer: formatSinger(decodeName(item.artist ?? '')),
    name: decodeName(item.name ?? ''),
    albumName: decodeName(item.album ?? ''),
    albumId: item.albumid ?? '',
    songmid: item.rid,
    source: 'kw',
    interval: formatPlayTime(parseInt(item.duration ?? 0)),
    img: (item.img ?? '').replace(/^http:\/\//, 'https://'),
    lrc: null,
    otherSource: null,
    types,
    _types,
    typeUrl: {},
  }
}

/** 拉取登录账号的每日推荐原始歌曲列表（30 首，按收听喜好生成） */
const requestDailyRecommend = async(account) => {
  const userId = pickCookie(account.cookie, 'userid') || account.uid
  if (!userId || userId == '0') throw new Error('AUTH_REQUIRED')
  const sid = pickCookie(account.cookie, 'sid') || ''
  const { body, statusCode } = await httpFetch(buildDailyRecommendUrl(userId, sid), {
    headers: { 'User-Agent': USER_AGENT },
  }).promise
  if (statusCode != 200) throw new Error('酷我每日推荐获取失败')
  const block = body.child?.[0]
  return {
    title: block?.title || '每日推荐',
    list: (block?.child ?? []).map(item => item.data).filter(Boolean),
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
    // 网页登录只写 userid / sid / uname3 / pic3，没有 kw_token（那是接口密码登录才有的）
    const userId = pickCookie(account.cookie, 'userid') || account.uid
    if (!userId || userId == '0') return null
    // 用推荐歌单接口做一次连通性校验：网络异常会抛出，交由上层区分「网络失败」和「登录失效」；
    // 歌单为空不算失效（新账号 / 接口波动都可能返回空）
    await requestRcmPlaylists(account)
    return {
      ...account,
      uid: String(userId),
      nickname: decode(pickCookie(account.cookie, 'uname3') || pickCookie(account.cookie, 'uname')) || account.nickname,
      avatar: decode(pickCookie(account.cookie, 'pic3') || pickCookie(account.cookie, 'pic')) || account.avatar,
      updatedAt: Date.now(),
    }
  },

  async logout() {
    // 清掉登录窗口分区里的 Cookie，避免退出后再登录时被旧 Cookie 直接判定成已登录
    await clearAccountLogin('kw')
  },

  async getDailyRecommend(account) {
    if (!account?.cookie) throw new Error('AUTH_REQUIRED')
    const { list: rawList, title } = await requestDailyRecommend(account)
    const list = rawList.map(filterDailyMusic).filter(item => item.songmid)
    if (!list.length) throw new Error('酷我每日推荐为空')
    return { list, total: list.length, updatedAt: Date.now(), title }
  },
}

export default accountApi
