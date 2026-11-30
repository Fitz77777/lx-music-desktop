declare namespace LX {
  namespace Account {
    interface Info {
      source: LX.OnlineSource
      uid?: string
      nickname?: string
      avatar?: string
      cookie: string
      /** 桌面端只支持网页登录窗口，这里保留完整取值，便于和移动端共用账号结构 */
      authType: 'qr' | 'password' | 'sms' | 'cookie' | 'web'
      loginAt: number
      updatedAt: number
    }

    interface DailyListInfo {
      list: LX.Music.MusicInfoOnline[]
      total: number
      updatedAt: number
      title?: string
    }

    interface Api {
      source: LX.OnlineSource
      name: string
      check: (account: Info) => Promise<Info | null>
      logout: (account: Info) => Promise<void>
      getDailyRecommend: (account: Info | null) => Promise<DailyListInfo>
    }
  }
}
