<template>
  <a
    class="github cards"
    :href="profileUrl"
    target="_blank"
    rel="noopener noreferrer"
  >
    <div class="head">
      <Icon size="20">
        <Github />
      </Icon>
      <span class="name">GitHub</span>
      <span class="arrow">↗</span>
    </div>

    <div v-if="data" class="stats">
      <div class="stat">
        <b>{{ data.repos }}</b>
        <span>仓库</span>
      </div>
      <div class="stat">
        <b>{{ data.followers }}</b>
        <span>关注者</span>
      </div>
      <div v-if="data.latest" class="stat latest">
        <b class="text-hidden">{{ data.latest.name }}</b>
        <span>{{ pushedText }}</span>
      </div>
    </div>

    <div v-else class="stats muted">
      <span>点击查看主页</span>
    </div>
  </a>
</template>

<script setup>
import { Icon } from "@vicons/utils";
import { Github } from "@vicons/fa";

const profileUrl = "https://github.com/BAJJDY";
const data = ref(null);

// 接口带 30 分钟缓存；失败（比如被限流）就退化成一张纯链接卡片
onMounted(async () => {
  try {
    const res = await fetch("/api/github", { cache: "no-store" });
    if (!res.ok) return;
    const payload = await res.json();
    if (payload?.ok) data.value = payload;
  } catch {
    // 忽略：保持退化卡片
  }
});

const pushedText = computed(() => {
  const pushed = data.value?.latest?.pushed;
  if (!pushed) return "最近更新";
  const diff = Date.now() - new Date(pushed).getTime();
  const day = 24 * 60 * 60 * 1000;
  if (!Number.isFinite(diff) || diff < 0) return "最近更新";
  if (diff < 60 * 60 * 1000) return "刚刚更新";
  if (diff < day) return `${Math.floor(diff / (60 * 60 * 1000))} 小时前`;
  if (diff < 30 * day) return `${Math.floor(diff / day)} 天前`;
  return new Date(pushed).toLocaleDateString("zh-CN");
});
</script>

<style lang="scss" scoped>
.github {
  display: block;
  margin-top: 0.75rem;
  padding: 12px 16px;
  width: 100%;
  color: #fff;
  animation: fade 0.5s;

  .head {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 0.95rem;
    opacity: 0.92;

    .name {
      flex: 1;
      letter-spacing: 0.02em;
    }

    .arrow {
      opacity: 0.6;
      font-size: 0.85rem;
      transition: transform 0.25s ease;
    }
  }

  .stats {
    display: flex;
    align-items: flex-end;
    gap: 18px;
    margin-top: 8px;

    .stat {
      display: flex;
      flex-direction: column;
      line-height: 1.15;

      b {
        font-family: "UnidreamLED", "Pacifico-Regular", sans-serif;
        font-size: 1.15rem;
        font-weight: 600;
      }

      span {
        font-size: 0.72rem;
        opacity: 0.62;
      }
    }

    .latest {
      flex: 1;
      min-width: 0;
      text-align: right;

      b {
        font-family: inherit;
        font-size: 0.85rem;
        font-weight: 500;
      }
    }
  }

  .muted {
    margin-top: 6px;
    font-size: 0.8rem;
    opacity: 0.6;
  }

  &:hover .arrow {
    transform: translate(2px, -2px);
  }

  &:active {
    transform: scale(0.99);
  }
}

@media (max-width: 720px) {
  .github {
    margin-top: 0.5rem;
    padding: 10px 12px;

    .stats {
      gap: 14px;

      .stat b {
        font-size: 1rem;
      }
    }
  }
}
</style>
