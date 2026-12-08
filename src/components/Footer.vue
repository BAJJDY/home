<template>
  <footer id="footer" :class="store.footerBlur ? 'blur' : null">
    <div class="power">
      <span class="text">Copyright</span>
      <span class="text">&copy;</span>
      <span class="text">{{ siteStartYear }}</span>
      <a :href="siteUrl" class="text">{{ siteAnthor }}</a>
      <span v-if="visitsReady" class="text visits">
        访客 <b id="busuanzi_value_site_uv">-</b> · 浏览 <b id="busuanzi_value_site_pv">-</b>
      </span>
      <a
        v-if="siteIcp"
        class="text icp"
        href="https://beian.miit.gov.cn/"
        target="_blank"
        rel="noopener noreferrer"
      >
        {{ siteIcp }}
      </a>
    </div>
  </footer>
</template>

<script setup>
import { mainStore } from "@/store";

const store = mainStore();

// 版权年份：配置里是区间就原样用；只写单一年份时自动补到当前年
const rawStartYear = import.meta.env.VITE_SITE_START_YEAR || "";
// 不蒜子脚本注入后自己填数字；这里只控制占位是否显示
const visitsReady = ref(true);
onMounted(() => {
  // 5 秒内没填上就认为脚本被拦/超时，隐藏这一块，避免显示 "-"
  setTimeout(() => {
    const el = document.getElementById("busuanzi_value_site_uv");
    if (el && el.textContent.trim() === "-") visitsReady.value = false;
  }, 5000);
});

const siteStartYear = computed(() => {
  if (!rawStartYear) return "";
  if (rawStartYear.includes("-")) return rawStartYear;
  const startYear = Number(rawStartYear);
  const nowYear = new Date().getFullYear();
  if (!Number.isFinite(startYear)) return rawStartYear;
  return nowYear > startYear ? `${startYear}-${nowYear}` : String(startYear);
});
const siteIcp = ref(import.meta.env.VITE_SITE_ICP);
const siteAnthor = ref(import.meta.env.VITE_SITE_ANTHOR);
const siteUrl = computed(() => {
  const url = import.meta.env.VITE_SITE_URL;
  if (!url) return "https://www.bajjdy.top";
  if (!url.startsWith("http://") && !url.startsWith("https://")) {
    return "//" + url;
  }
  return url;
});
</script>

<style lang="scss" scoped>
#footer {
  width: 100%;
  position: absolute;
  bottom: 0;
  left: 0;
  height: 46px;
  line-height: 46px;
  text-align: center;
  z-index: 0;
  font-size: 14px;
  .power {
    animation: fade 0.3s;
    .text {
      font-family: "FooterFont", sans-serif;
      margin: 0 2px;
    }
  }
  &.blur {
    backdrop-filter: blur(10px);
    background: rgb(0 0 0 / 25%);
    font-size: 16px;
  }
  @media (max-width: 720px) {
    font-size: 0.85rem;
    &.blur {
      font-size: 0.85rem;
    }
  }
}
</style>