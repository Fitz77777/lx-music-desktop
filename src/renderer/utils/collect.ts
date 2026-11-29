import { userLists } from '@renderer/store/list/state'
import { removeUserList } from '@renderer/store/list/action'
import { dialog } from '@renderer/plugins/Dialog'

/**
 * 查找某个在线歌单 / 排行榜是否已收藏到「我的列表」。
 *
 * 历史数据里 `sourceListId` 有「原始 id」和「source__id」两种写法，
 * 所以调用方把所有可能的 key 都传进来。
 */
export const findCollectedList = (keys: Array<string | undefined>) => {
  const keyList = keys.filter((item): item is string => !!item)
  if (!keyList.length) return undefined
  return userLists.find(list => !!list.sourceListId && keyList.includes(list.sourceListId))
}

/**
 * 已收藏的在线歌单 / 排行榜再次点击时取消收藏：
 * 确认后把它从「我的列表」移除（不是更新歌单内容）。
 */
export const cancelCollectedList = async(target: LX.List.UserListInfo) => {
  const confirmed = await dialog.confirm({
    message: window.i18n.t('collect_cancel_tip', { name: target.name }),
    cancelButtonText: window.i18n.t('cancel_button_text'),
    confirmButtonText: window.i18n.t('collect_cancel_confirm'),
  })
  if (!confirmed) return false
  await removeUserList([target.id])
  return true
}
