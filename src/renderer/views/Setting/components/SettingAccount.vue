<template lang="pug">
dt#account {{ $t('setting__account') }}
dd
  div(v-for="item in sourceList" :key="item.id" :class="$style.row")
    div(:class="$style.info")
      div(:class="$style.name") {{ item.name }}
      div(:class="[$style.status, accounts[item.id] ? $style.logged : null]")
        | {{ accounts[item.id] ? ($t('account_status_logged_in') + (accounts[item.id]?.nickname ? ' · ' + accounts[item.id]?.nickname : '')) : $t('account_status_not_logged_in') }}
    div(:class="$style.actions")
      base-btn(v-if="accounts[item.id]" class="btn" min @click="handleRefresh(item.id)") {{ $t('account_refresh_status') }}
      base-btn(v-if="accounts[item.id]" class="btn" min @click="handleLogout(item.id)") {{ $t('account_logout') }}
      base-btn(v-else class="btn" min @click="handleLogin(item.id)") {{ $t('account_login') }}
</template>

<script setup lang="ts">
import { computed } from '@common/utils/vueTools'
import { accounts } from '@renderer/store/account'
import { refreshAccount, saveAccount, logoutAccount } from '@renderer/core/account'
import { supportedAccountSources, getAccountApi } from '@renderer/utils/musicSdk/account'
import { openAccountLogin } from '@renderer/utils/ipc'

const sourceList = computed(() => supportedAccountSources.map(id => ({
  id,
  name: getAccountApi(id)?.name ?? id,
})))

const handleLogin = async(source: LX.OnlineSource) => {
  const cookie = await openAccountLogin(source)
  if (!cookie) return
  const now = Date.now()
  const base: LX.Account.Info = {
    source,
    cookie,
    authType: 'password',
    loginAt: now,
    updatedAt: now,
  }
  const api = getAccountApi(source)
  let info: LX.Account.Info | null = null
  try {
    info = api ? await api.check(base) : null
  } catch {}
  saveAccount(info ?? base)
}

const handleRefresh = async(source: LX.OnlineSource) => {
  await refreshAccount(source)
}

const handleLogout = async(source: LX.OnlineSource) => {
  await logoutAccount(source)
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.row {
  display: flex;
  align-items: center;
  padding: 10px 15px;
  border-bottom: var(--color-list-header-border-bottom);
}
.info {
  flex: auto;
  min-width: 0;
}
.name {
  font-size: 14px;
}
.status {
  margin-top: 3px;
  font-size: 12px;
  color: var(--color-font-label);
  &.logged {
    color: var(--color-primary);
  }
}
.actions {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
}
</style>
