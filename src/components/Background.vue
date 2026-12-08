<template>
  <div class="bg-box">
    <img
      v-if="bgUrl"
      :src="bgUrl"
      :key="bgUrl"
      class="bg"
      draggable="false"
      alt=""
      aria-hidden="true"
      @load="onImgLoad"
      @error="onImgError"
    />
    <!-- 装饰层：缓慢漂移的极光光斑，让纯色/慢速壁纸也不至于死板 -->
    <div class="aurora" aria-hidden="true">
      <span class="blob b1" />
      <span class="blob b2" />
      <span class="blob b3" />
    </div>
    <!-- 桌面端：跟随指针的一团柔光 -->
    <div class="cursor-glow" aria-hidden="true" />
  </div>
</template>

<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from "vue";
import { mainStore } from "@/store";

const emit = defineEmits(["loadComplete"]);

const store = mainStore();
const bgUrl = ref("");
let loadCompleteEmitted = false;
let isInitialized = false;
let loadToken = 0;
let revealTimer = null;

// 首张最多等 15s（上游常给 2~4MB 原图），换槽重试只给 7s
const FIRST_TIMEOUT = 15000;
const RETRY_TIMEOUT = 7000;
const MAX_RETRY = 2;

// 不做任何缓存：每次都用新的时间戳取图，保证刷新/切换都换一张
const isFjType = (type) => type == 1 || type === "1";

const generateUrl = (type, offset = 0) => {
  const base = isFjType(type) ? "/api/fj" : "/api/dm";
  return `${base}?t=${Date.now()}&r=${offset}`;
};

// 指针位置写进 CSS 变量，供 .cursor-glow 使用（移动端没有 hover，样式里会隐藏）
const onPointerMove = (e) => {
  const root = document.documentElement;
  root.style.setProperty("--mx", `${e.clientX}px`);
  root.style.setProperty("--my", `${e.clientY}px`);
};

const showContent = () => {
  clearTimeout(revealTimer);
  if (!store.imgLoadStatus) {
    store.setImgLoadStatus(true);
  }
  // App.vue 靠这个事件触发欢迎语/纪念日检查，原来组件没有 emit，等于一直没生效
  if (!loadCompleteEmitted) {
    loadCompleteEmitted = true;
    emit("loadComplete");
  }
};

// 后台预加载：加载成功再切换，避免加载期间露出破图/空白
const preload = (url, timeout) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    const timer = setTimeout(() => {
      img.src = "";
      reject(new Error("timeout"));
    }, timeout);

    img.onload = () => {
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      reject(new Error("error"));
    };
    img.src = url;
  });

const otherType = (type) => (type == 1 || type === "1" ? "2" : "1");

const changeBg = async (type) => {
  const token = ++loadToken;

  for (let attempt = 0; attempt <= MAX_RETRY; attempt++) {
    // 最后一次尝试换另一类图源：动漫图是 webp，个别浏览器解不了，风景图是 jpeg 更稳
    const useType = attempt === MAX_RETRY ? otherType(type) : type;
    const url = generateUrl(useType, attempt);
    try {
      await preload(url, attempt === 0 ? FIRST_TIMEOUT : RETRY_TIMEOUT);
      if (token !== loadToken) return;
      // 命中缓存时这里是瞬时的；换 src 后同 URL 会直接复用已下载的图
      bgUrl.value = url;
      showContent();
      return;
    } catch {
      // 换一个槽位继续试
    }
  }

  // 全部失败：保持空背景，由 .bg-box 的渐变兜底，但界面必须出来
  if (token === loadToken) {
    bgUrl.value = "";
    showContent();
  }
};

const onImgLoad = () => {
  showContent();
};

const onImgError = () => {
  // 预加载成功但解码失败等极端情况：清掉，走渐变底
  if (bgUrl.value) bgUrl.value = "";
};

watch(
  () => store.coverType,
  (newType) => {
    if (!isInitialized) return;
    changeBg(newType);
  }
);

onMounted(() => {
  window.addEventListener("pointermove", onPointerMove, { passive: true });

  // 兜底：图片再慢，1.2s 后也把界面放出来（原来只在图片加载成功时才显示，
  // 上游稍慢就会一直停在"加载中"）
  revealTimer = setTimeout(showContent, 1200);
  changeBg(store.coverType);
  isInitialized = true;
});

onBeforeUnmount(() => {
  loadToken += 1;
  clearTimeout(revealTimer);
  window.removeEventListener("pointermove", onPointerMove);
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
  // 加载中/失败时的底色，不会出现白屏或 alt 文字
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
  animation: fade-in 0.45s ease-out forwards;
}

/* 极光光斑层 */
.aurora {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  mix-blend-mode: screen;
  opacity: 0.55;
}

.blob {
  position: absolute;
  width: 62vmax;
  height: 62vmax;
  border-radius: 50%;
  filter: blur(64px);
  opacity: 0.32;
  will-change: transform;
  animation: drift 28s ease-in-out infinite alternate;
}

.b1 {
  top: -22%;
  left: -14%;
  background: radial-gradient(circle, #5b8cff 0%, transparent 62%);
}

.b2 {
  right: -18%;
  bottom: -26%;
  background: radial-gradient(circle, #ff7ac6 0%, transparent 62%);
  animation-duration: 36s;
}

.b3 {
  top: 28%;
  right: 6%;
  background: radial-gradient(circle, #2ee6c8 0%, transparent 62%);
  animation-duration: 44s;
}

@keyframes drift {
  from {
    transform: translate3d(0, 0, 0) scale(1);
  }
  to {
    transform: translate3d(7vmax, -5vmax, 0) scale(1.16);
  }
}

/* 指针柔光：只有支持 hover 的设备才显示 */
.cursor-glow {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(
    340px circle at var(--mx, 50%) var(--my, 50%),
    rgba(255, 255, 255, 0.13),
    transparent 62%
  );
}

@media (hover: none) {
  .cursor-glow {
    display: none;
  }
}

/* 移动端少画一个大光斑，省点 GPU */
@media (max-width: 720px) {
  .aurora {
    opacity: 0.45;
  }

  .blob {
    filter: blur(48px);
  }

  .b3 {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .blob {
    animation: none;
  }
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
