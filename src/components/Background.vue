<template>
  <div class="bg-box">
    <img
      v-if="bgUrl"
      :src="bgUrl"
      :key="bgUrl"
      class="bg"
      @load="onImgLoad"
      @error="onImgError"
      draggable="false"
      alt="壁纸"
    />
  </div>
</template>

<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from "vue";
import { mainStore } from "@/store";

const store = mainStore();
const bgUrl = ref("");
let isInitialized = false;
let currentType = "";
// 单张图失败时最多换源重试的次数，避免无限重试打爆接口
let retryLeft = 0;
const MAX_RETRY = 3;

const showContent = () => {
  if (!store.imgLoadStatus) {
    store.setImgLoadStatus(true);
  }
};

const generateUrl = (type) => {
  const isFj = type == 1 || type === "1";
  return isFj ? "/api/fj?t=" + Date.now() : "/api/dm?t=" + Date.now();
};

// 直接用外部图源，不使用本地壁纸
const changeBg = (type, resetRetry = true) => {
  currentType = type;
  if (resetRetry) retryLeft = MAX_RETRY;
  bgUrl.value = generateUrl(type);
};

const onImgLoad = () => {
  showContent();
};

const onImgError = () => {
  if (retryLeft > 0) {
    retryLeft -= 1;
    // 上游偶发失败：换一个时间戳再取一次
    bgUrl.value = generateUrl(currentType);
    return;
  }
  // 全部失败：保持空背景，由 CSS 渐变兜底，不再重试
  bgUrl.value = "";
};

watch(
  () => store.coverType,
  (newType) => {
    if (!isInitialized) return;
    changeBg(newType);
  }
);

onMounted(() => {
  changeBg(store.coverType);
  isInitialized = true;
});

onBeforeUnmount(() => {
  retryLeft = 0;
});
</script>

<style lang="scss" scoped>
.bg-box {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  z-index: -1;
  overflow: hidden;
  // 图片加载期间/失败后的底色，避免出现纯白背景
  background:
    radial-gradient(circle at 30% 20%, #2f3640 0%, transparent 55%),
    linear-gradient(160deg, #1f2429 0%, #15181b 100%);
}

.bg {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  backface-visibility: hidden;
  animation: fade-in 0.4s ease-out forwards;
}

@keyframes fade-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
</style>
