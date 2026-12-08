<template>
  <div v-if="siteLinks[0]" class="links">
    <div class="line">
      <Icon size="20">
        <Link />
      </Icon>
      <span class="title">网站列表</span>
    </div>
    <Swiper
      v-if="siteLinks[0]"
      :modules="[Pagination, Mousewheel]"
      :slides-per-view="1"
      :space-between="40"
      :pagination="{
        el: '.swiper-pagination',
        clickable: true,
        bulletElement: 'div',
      }"
      :mousewheel="true"
    >
      <SwiperSlide v-for="site in siteLinksList" :key="site">
        <el-row class="link-all" :gutter="20">
          <el-col v-for="item in site" :span="8" :key="item.name">
            <div class="item cards" @click="jumpLink(item, $event)">
              <Icon size="26">
                <component :is="siteIcon[item.icon]" />
              </Icon>
              <span class="name text-hidden">{{ item.name }}</span>
              <span v-for="r in ripples[item.name] || []" :key="r.id" class="ripple" :style="r.style"></span>
            </div>
          </el-col>
        </el-row>
      </SwiperSlide>
      <div class="swiper-pagination" />
    </Swiper>
  </div>
</template>

<script setup>
import { Icon } from "@vicons/utils";
import {
  Link,
  Blog,
  Book,
  Cloud,
  Fire,
  LaptopCode,
  NetworkWired,
  FolderOpen,
  Smile,
} from "@vicons/fa";
import { Swiper, SwiperSlide } from "swiper/vue";
import { Pagination, Mousewheel } from "swiper";
import siteLinks from "@/assets/siteLinks.json";


const siteLinksList = computed(() => {
  const result = [];
  for (let i = 0; i < siteLinks.length; i += 6) {
    const subArr = siteLinks.slice(i, i + 6);
    result.push(subArr);
  }
  return result;
});

const siteIcon = {
  Blog,
  Cloud,
  Book,
  Fire,
  LaptopCode,
  NetworkWired,
  FolderOpen,
  Smile,
};

const ripples = ref({});

const jumpLink = (data, event) => {
  // 波纹动画
  const itemEl = event.currentTarget;
  const rect = itemEl.getBoundingClientRect();
  const size = Math.max(rect.width, rect.height) * 2;
  const x = event.clientX - rect.left - size / 2;
  const y = event.clientY - rect.top - size / 2;
  const id = Date.now() + Math.random();
  const style = {
    width: size + "px",
    height: size + "px",
    top: y + "px",
    left: x + "px",
  };
  if (!ripples.value[data.name]) {
    ripples.value[data.name] = [];
  }
  ripples.value[data.name].push({ id, style });
  setTimeout(() => {
    if (ripples.value[data.name]) {
      ripples.value[data.name] = ripples.value[data.name].filter((r) => r.id !== id);
    }
  }, 600);

  // 跳转
  setTimeout(() => {
    window.open(data.link, "_blank");
  }, 200);
};
</script>

<style lang="scss" scoped>
.links {
  width: 100%;
  margin-top: 1.5rem;
  display: flex;
  flex-direction: column;
  animation: fade 0.5s;
  .line {
    display: flex;
    align-items: center;
    height: 40px;
    margin-bottom: 1rem;
    .title {
      margin-left: 8px;
      font-size: 1.1rem;
    }
  }
  .swiper {
    width: 100%;
  }
  .link-all {
    // 不再写死 220px：hover 的上浮 + 缩放会被 swiper 的 overflow 裁掉
    height: auto;
    padding: 8px 0 2px;
    // 第二行（第 4 个起）与第一行拉开间距；站点少于 4 个时这条规则不会生效
    .el-col:nth-child(n + 4) {
      margin-top: 18px;
    }
    .item {
      position: relative;
      height: 96px;
      width: 100%;
      display: flex;
      align-items: center;
      flex-direction: row;
      justify-content: center;
      padding: 0 10px;
      animation: fade 0.5s;
      overflow: hidden;
      cursor: pointer;
      border-radius: 16px;
      // 底色交给 .cards 的玻璃层，这里只叠一层极淡的描边
      box-shadow:
        0 0 0 1px rgba(255, 255, 255, 0.06),
        inset 0 1px 0 rgba(255, 255, 255, 0.08);
      transition:
        transform 0.28s cubic-bezier(0.34, 1.56, 0.64, 1),
        background-color 0.28s ease,
        box-shadow 0.28s ease,
        border-color 0.28s ease;
      // Liquid Glass button 的悬停态：玻璃在指针下膨胀（常驻只用便宜的半透明底）
      &:hover {
        transform: translateY(-2px) scale(1.02);
        background: rgba(255, 255, 255, 0.1);
        box-shadow:
          0 0 0 1px rgba(255, 255, 255, 0.24),
          0 10px 26px rgba(0, 0, 0, 0.2),
          inset 0 1px 0 rgba(255, 255, 255, 0.16);
      }
      &:active {
        transform: scale(0.96);
        transition-duration: 0.12s;
      }
      .ripple {
        position: absolute;
        border-radius: 50%;
        background: rgba(255, 255, 255, 0.4);
        transform: scale(0);
        animation: ripple 0.6s ease-out;
        pointer-events: none;
      }
      .name {
        margin-left: 12px;
        font-size: 1rem;
      }
    }
  }
}

@keyframes ripple {
  to {
    transform: scale(2);
    opacity: 0;
  }
}

@media (max-width: 720px) {
  .links {
    margin-top: 1rem;
    .link-all {
      height: auto;
      padding: 6px 0 2px;
      .item {
        height: 78px;
        flex-direction: column;
        padding: 5px;
        .name {
          margin-left: 0;
          margin-top: 6px;
          font-size: 0.85rem;
        }
      }
    }
  }
}
</style>