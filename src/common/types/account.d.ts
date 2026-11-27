declare namespace LX {
  namespace Account {
    interface Info {
      source: LX.OnlineSource
      uid?: string
      nickname?: string
      avatar?: string
      cookie: string
      authType: 'qr' | 'password' | 'sms'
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
