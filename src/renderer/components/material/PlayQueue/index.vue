<template>
  <div :class="$style.queue">
    <div :class="$style.header">
      <span :class="$style.title">{{ $t('player__play_queue') }}</span>
      <span :class="$style.count">{{ list.length }}</span>
    </div>
    <div :class="$style.body">
      <div v-if="!list.length" :class="$style.empty">{{ $t('player__play_queue_empty') }}</div>
      <base-virtualized-list
        v-else
        ref="listRef"
        :list="renderList"
        key-name="_key"
        :item-height="itemHeight"
        container-class="scroll"
      >
        <template #default="{ item, index }">
          <div
            :class="[$style.item, { [$style.active]: index == currentIndex }]"
            :title="item.name"
            @click="handlePlay(index)"
          >
            <span :class="$style.index">{{ index + 1 }}</span>
            <span :class="$style.name">{{ item.name }}</span>
            <span :class="$style.singer">{{ item.singer }}</span>
            <span :class="$style.time">{{ item.interval }}</span>
          </div>
        </template>
      </base-virtualized-list>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from '@common/utils/vueTools'
import { getListMusics } from '@renderer/store/list/action'
import { playInfo, playMusicInfo } from '@renderer/store/player/state'
import { playList } from '@renderer/core/player'

const props = defineProps({
  /** 要展示的列表 id，默认当前播放歌曲所在列表 */
  listId: { type: String, default: null },
})

const itemHeight = 44

const list = ref([])
const listRef = ref()

const currentListId = computed(() => props.listId ?? playMusicInfo.listId)

const currentIndex = computed(() => {
  return currentListId.value && currentListId.value == playMusicInfo.listId ? playInfo.playIndex : -1
})

// 队列里可能有重复歌曲，用自增 key 避免虚拟列表的 key 冲突
const renderList = computed(() => list.value.map((item, index) => ({ ...item, _key: index })))

const scrollToCurrent = () => {
  if (currentIndex.value < 0) return
  listRef.value?.scrollToIndex(currentIndex.value)
}

const load = async() => {
  const id = currentListId.value
  const musics = id ? await getListMusics(id) : []
  // 异步期间列表可能已切换
  if (id != currentListId.value) return
  list.value = musics
  scrollToCurrent()
}

watch([currentListId, () => playMusicInfo.listId], () => { void load() }, { immediate: true })
watch(currentIndex, () => { scrollToCurrent() })

const handlePlay = (index) => {
  const id = currentListId.value
  if (!id) return
  playList(id, index)
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.queue {
  display: flex;
  flex-flow: column nowrap;
  height: 100%;
  min-height: 0;
  color: var(--color-font);
  background-color: var(--color-main-background);
}
.header {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  border-bottom: 1px solid var(--color-primary-light-600-alpha-400);
}
.title {
  font-size: 14px;
  font-weight: 600;
}
.count {
  font-size: 12px;
  color: var(--color-font-label);
}
.body {
  flex: auto;
  min-height: 0;
  position: relative;
}
.empty {
  position: absolute;
  width: 100%;
  top: 40%;
  text-align: center;
  font-size: 13px;
  color: var(--color-font-label);
}
.item {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 44px;
  padding: 0 12px;
  font-size: 13px;
  cursor: pointer;
  transition: background-color @transition-fast;

  &:hover {
    background-color: var(--color-primary-light-600-alpha-500);
  }

  &.active {
    color: var(--color-primary);
    background-color: var(--color-primary-light-500-alpha-600);

    .index {
      color: var(--color-primary);
    }
  }
}
.index {
  flex: 0 0 26px;
  text-align: right;
  font-size: 12px;
  color: var(--color-font-label);
  font-variant-numeric: tabular-nums;
}
.name {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.singer {
  flex: 0 1 30%;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  color: var(--color-font-label);
}
.time {
  flex: none;
  font-size: 12px;
  color: var(--color-font-label);
  font-variant-numeric: tabular-nums;
}
</style>
