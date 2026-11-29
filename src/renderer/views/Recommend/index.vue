<template>
  <div :class="$style.recommend">
    <div :class="$style.header">
      <base-tab v-model="source" :list="sourceList" :class="$style.tab" @change="handleSourceChange" />
      <div :class="$style.actions">
        <span v-if="account" :class="$style.accountName">{{ account?.nickname || accountName }}</span>
      </div>
    </div>

    <div v-if="!account" :class="$style.loginTip">
      <p :class="$style.loginTitle">{{ $t('account_login_required_title', { name: accountName }) }}</p>
      <p :class="$style.loginDesc">{{ $t('account_login_required_tip') }}</p>
      <base-btn class="btn" @click="login">{{ $t('recommend_go_login') }}</base-btn>
    </div>

    <div v-else :class="$style.content">
      <div :class="$style.listHeader">
        <span>{{ account?.nickname || accountName }}</span>
        <span :class="$style.date">{{ today }}</span>
        <base-btn class="btn" min :disabled="!list.length || loading" @click="handlePlayList(0)">{{ $t('recommend_play_all') }}</base-btn>
        <base-btn class="btn" min :disabled="!list.length || loading" @click="handleCollect">{{ collected ? $t('list__collected') : $t('list__collect') }}</base-btn>
        <base-btn class="btn" min :disabled="loading" @click="load(true)">{{ $t('recommend_refresh') }}</base-btn>
      </div>
      <div :class="$style.list">
        <material-online-list
          :list="list"
          :page="1"
          :limit="limit"
          :total="list.length"
          :no-item="noItem"
          @play-list="handlePlayList"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, toRaw, watch } from '@common/utils/vueTools'
import { accounts } from '@renderer/store/account'
import { supportedAccountSources, getAccountApi } from '@renderer/utils/musicSdk/account'
import { getDailyDateKey, getDailyRecommend, saveAccount } from '@renderer/core/account'
import { openAccountLogin } from '@renderer/utils/ipc'
import { createUserList, removeUserList, setTempList } from '@renderer/store/list/action'
import { playList } from '@renderer/core/player/action'
import { userLists } from '@renderer/store/list/state'
import { dialog } from '@renderer/plugins/Dialog'
import { toMD5 } from '@renderer/utils'
import { LIST_IDS } from '@common/constants'

const source = ref<LX.OnlineSource>('wy')
const list = ref<LX.Music.MusicInfoOnline[]>([])
const loading = ref(false)
const error = ref('')

const account = computed(() => accounts[source.value])
const accountApi = computed(() => getAccountApi(source.value))
const accountName = computed(() => accountApi.value?.name ?? source.value)
const limit = computed(() => list.value.length || 1)
// 日期键同时用于展示和收藏快照，跨天后重新加载时刷新
const today = ref(getDailyDateKey())
const sourceListId = computed(() => `recommend__${source.value}__${today.value}`)
const collectedList = computed(() => userLists.find(l => l.sourceListId == sourceListId.value))
const collected = computed(() => !!collectedList.value)
const noItem = computed(() => {
  if (loading.value) return window.i18n.t('recommend_loading')
  if (error.value) return error.value
  // 有数据时必须返回空字符串，否则列表会被「空状态」遮住
  if (list.value.length) return ''
  return window.i18n.t('recommend_empty')
})

const sourceList = computed(() => {
  return supportedAccountSources.map(id => ({
    id,
    label: getAccountApi(id)?.name ?? id,
  }))
})

const load = async(force = false) => {
  if (!account.value) {
    list.value = []
    return
  }
  today.value = getDailyDateKey()
  loading.value = true
  error.value = ''
  try {
    const result = await getDailyRecommend(source.value, force)
    list.value = result.list
  } catch (err) {
    list.value = []
    error.value = err instanceof Error && err.message ? err.message : window.i18n.t('recommend_load_failed')
  } finally {
    loading.value = false
  }
}

const login = async() => {
  const cookie = await openAccountLogin(source.value)
  if (!cookie) return
  const now = Date.now()
  const base: LX.Account.Info = {
    source: source.value,
    cookie,
    authType: 'password',
    loginAt: now,
    updatedAt: now,
  }
  const api = getAccountApi(source.value)
  let info: LX.Account.Info | null = null
  try {
    info = api ? await api.check(base) : null
  } catch {}
  saveAccount(info ?? base)
  await load(true)
}

const handleSourceChange = () => {
  void load()
}

const handlePlayList = (index: number) => {
  if (!list.value.length) return
  const listId = `recommend__${source.value}`
  // 传给 IPC 的必须是普通数组，直接传响应式数组会报 An object could not be cloned
  void setTempList(listId, [...list.value]).then(() => {
    playList(LIST_IDS.TEMP, index)
  })
}

// 收藏当天推荐为本地歌单快照；不标记在线音源，避免出现无意义的「更新」
// 已收藏后再点一次是取消收藏（与手机版 / 车机版一致）
const handleCollect = async() => {
  if (!list.value.length) return
  const target = collectedList.value
  if (target) {
    const confirmed = await dialog.confirm({
      message: window.i18n.t('collect_cancel_tip', { name: target.name }),
      cancelButtonText: window.i18n.t('cancel_button_text'),
      confirmButtonText: window.i18n.t('collect_cancel_confirm'),
    })
    if (!confirmed) return
    await removeUserList([target.id])
    return
  }
  await createUserList({
    name: window.i18n.t('recommend_daily_list_name', { name: accountName.value, date: today.value }),
    id: `${source.value}_${toMD5(sourceListId.value)}`,
    // 传给 IPC 前必须去掉响应式代理，否则主进程 structuredClone 会报
    // 「An object could not be cloned」，歌单一首歌都写不进去
    list: list.value.map(toRaw),
    sourceListId: sourceListId.value,
  })
}

watch(() => account.value?.updatedAt, () => {
  void load()
})

watch(source, () => {
  list.value = []
  void load()
}, { immediate: true })
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.recommend {
  height: 100%;
  display: flex;
  flex-flow: column nowrap;
  position: relative;
}
.header {
  flex: none;
  display: flex;
  align-items: center;
  padding: 0 15px;
  height: 42px;
  border-bottom: var(--color-list-header-border-bottom);
}
.tab {
  flex: auto;
}
.actions {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
}
.accountName {
  .mixin-ellipsis-1();
  max-width: 160px;
  font-size: 13px;
  color: var(--color-font-label);
}
.content {
  flex: auto;
  display: flex;
  flex-flow: column nowrap;
  min-height: 0;
}
.listHeader {
  flex: none;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 15px;
  font-size: 14px;
}
.date {
  flex: auto;
  color: var(--color-font-label);
  font-size: 12px;
}
.list {
  flex: auto;
  position: relative;
  min-height: 0;
}
.loginTip {
  flex: auto;
  display: flex;
  flex-flow: column nowrap;
  align-items: center;
  justify-content: center;
  padding: 40px;
}
.loginTitle {
  font-size: 18px;
  margin-bottom: 8px;
}
.loginDesc {
  font-size: 13px;
  color: var(--color-font-label);
  margin-bottom: 20px;
}
</style>
