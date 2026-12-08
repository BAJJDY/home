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
let preloadToken = 0;
let isInitialized = false;

// 本地图先上屏（秒开），远程随机图在后台加载完再替换。
// 上游偶尔返回几 MB 原图，超过这个时间就不再等了
const REMOTE_TIMEOUT = 15000;

const localWallpapers = {
  fj: [
    "/images/background1.jpg",
    "/images/background2.jpg",
    "/images/background3.jpg",
    "/images/background4.jpg",
    "/images/background5.jpg",
  ],
  dm: [
    "/images/background6.jpg",
    "/images/background7.jpg",
    "/images/background8.jpg",
    "/images/background9.jpg",
    "/images/background10.jpg",
  ],
};

const isRemoteUrl = (url) => typeof url === "string" && url.startsWith("/api/");

const showContent = () => {
  if (!store.imgLoadStatus) {
    store.setImgLoadStatus(true);
  }
};

const generateUrl = (type) => {
  const isFj = type == 1 || type === "1";
  return isFj ? "/api/fj?t=" + Date.now() : "/api/dm?t=" + Date.now();
};

const getLocalWallpaper = (type) => {
  const isFj = type == 1 || type === "1";
  const list = isFj ? localWallpapers.fj : localWallpapers.dm;
  return list[Math.floor(Math.random() * list.length)];
};

const changeBg = (type, forceLocal = false) => {
  const token = ++preloadToken;

  // 1. 本地壁纸立即显示，页面不会出现空白背景
  bgUrl.value = getLocalWallpaper(type);
  showContent();

  if (forceLocal) return;

  // 2. 后台加载远程随机图，成功后再替换（同 URL 命中浏览器缓存，替换是瞬时的）
  const remoteUrl = generateUrl(type);
  const img = new Image();
  const timer = setTimeout(() => {
    if (token === preloadToken) img.src = "";
  }, REMOTE_TIMEOUT);

  img.onload = () => {
    clearTimeout(timer);
    if (token !== preloadToken) return;
    bgUrl.value = remoteUrl;
  };
  img.onerror = () => {
    clearTimeout(timer);
    // 远程失败就保持本地图，不做循环重试
  };
  img.src = remoteUrl;
};

const onImgLoad = () => {
  showContent();
};

const onImgError = () => {
  // 当前是远程图且加载失败：退回本地图
  if (isRemoteUrl(bgUrl.value)) {
    bgUrl.value = getLocalWallpaper(store.coverType);
  }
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
  preloadToken += 1;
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