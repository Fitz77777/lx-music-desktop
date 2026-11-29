<template>
  <div :class="$style.controlBtn">
    <!-- <common-volume-bar /> -->
    <button :class="$style.titleBtn" :aria-label="$t('player__add_music_to')" @click="addMusicTo">
      <svg version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" width="90%" viewBox="0 0 512 512" space="preserve">
        <use xlink:href="#icon-add-2" />
      </svg>
    </button>
    <button :class="$style.titleBtn" :aria-label="toggleDesktopLyricBtnTitle" @click="toggleDesktopLyric" @contextmenu="toggleLockDesktopLyric">
      <svg v-show="appSetting['desktopLyric.enable']" version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" height="100%" viewBox="0 0 512 512" space="preserve">
        <use xlink:href="#icon-desktop-lyric-on" />
      </svg>
      <svg v-show="!appSetting['desktopLyric.enable']" version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" height="100%" viewBox="0 0 512 512" space="preserve">
        <use xlink:href="#icon-desktop-lyric-off" />
      </svg>
    </button>
    <common-volume-btn />
    <common-toggle-play-mode-btn />
    <button ref="domQueueBtn" :class="[$style.titleBtn, { [$style.active]: isShowQueue }]" :aria-label="$t('player__play_queue')" :title="$t('player__play_queue')" @click.stop="toggleQueue">
      <svg version="1.1" xmlns="http://www.w3.org/2000/svg" xlink="http://www.w3.org/1999/xlink" height="100%" viewBox="0 0 24 24" space="preserve">
        <use xlink:href="#icon-play-queue" />
      </svg>
    </button>
    <common-list-add-modal v-model:show="isShowAddMusicTo" :music-info="playMusicInfo.musicInfo" />
    <teleport to="body">
      <transition enter-active-class="animated-fast fadeIn" leave-active-class="animated-fast fadeOut">
        <div v-if="isShowQueue" :class="$style.queuePopup" :style="queueStyle" @click.stop>
          <play-queue />
        </div>
      </transition>
    </teleport>
  </div>
</template>

<script>
import { onBeforeUnmount, ref, watch } from '@common/utils/vueTools'
import useToggleDesktopLyric from '@renderer/utils/compositions/useToggleDesktopLyric'
import { musicInfo, playMusicInfo } from '@renderer/store/player/state'
import { appSetting } from '@renderer/store/setting'
import PlayQueue from '@renderer/components/material/PlayQueue/index.vue'

export default {
  components: {
    PlayQueue,
  },
  setup() {
    const isShowAddMusicTo = ref(false)
    const domQueueBtn = ref()
    const isShowQueue = ref(false)
    const queueStyle = ref({})
    const handleDocumentClick = () => {
      isShowQueue.value = false
    }
    const toggleQueue = () => {
      if (isShowQueue.value) {
        isShowQueue.value = false
        return
      }
      const rect = domQueueBtn.value?.getBoundingClientRect()
      if (rect) {
        // 弹层固定定位在按钮上方，避免被播放栏容器裁切
        queueStyle.value = {
          right: `${Math.max(12, window.innerWidth - rect.right)}px`,
          bottom: `${window.innerHeight - rect.top + 10}px`,
        }
      }
      isShowQueue.value = true
    }
    watch(isShowQueue, show => {
      if (show) document.addEventListener('click', handleDocumentClick)
      else document.removeEventListener('click', handleDocumentClick)
    })
    onBeforeUnmount(() => {
      document.removeEventListener('click', handleDocumentClick)
    })
    const {
      toggleDesktopLyricBtnTitle,
      toggleDesktopLyric,
      toggleLockDesktopLyric,
    } = useToggleDesktopLyric()
    const addMusicTo = () => {
      if (!musicInfo.id) return
      isShowAddMusicTo.value = true
    }
    return {
      appSetting,
      domQueueBtn,
      isShowQueue,
      queueStyle,
      toggleQueue,
      isShowAddMusicTo,
      toggleDesktopLyricBtnTitle,
      toggleDesktopLyric,
      toggleLockDesktopLyric,
      addMusicTo,
      playMusicInfo,
    }
  },
}
</script>

<style lang="less" module>
@import '@renderer/assets/styles/layout.less';

.controlBtn {
  padding-left: 20px;
  padding-right: 10px;
  flex: none;
  display: flex;
  flex-flow: row nowrap;
  gap: 10px;

  button {
    color: var(--color-button-font);
  }
}

.titleBtn {
  flex: none;
  height: 100%;
  width: 24px;
  transition: @transition-fast;
  transition-property: color, opacity;
  // color: var(--color-button-font);
  display: flex;
  flex-flow: column nowrap;
  justify-content: center;
  align-items: center;
  background-color: transparent;
  border: none;
  width: 24px;
  padding: 0;

  opacity: .6;
  cursor: pointer;

  svg {
    filter: drop-shadow(0 0 1px rgba(0, 0, 0, 0.2));
  }
  &:hover {
    opacity: 1;
  }
  &:active {
    opacity: 1;
  }
  &.active {
    opacity: 1;
    color: var(--color-primary);
  }
}


.queuePopup {
  position: fixed;
  width: 360px;
  height: 56vh;
  max-height: 520px;
  display: flex;
  flex-flow: column nowrap;
  overflow: hidden;
  z-index: 100;
  background-color: var(--color-main-background);
  border: 1px solid var(--color-primary-light-600-alpha-500);
  border-radius: 10px;
  box-shadow: 0 6px 24px rgba(0, 0, 0, .18);
}

</style>
