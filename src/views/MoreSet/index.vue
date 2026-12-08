<template>
  <div class="set" @mouseenter="closeShow = true" @mouseleave="closeShow = false" @click.stop>
    <transition name="el-fade-in-linear">
      <close-one
        class="close"
        theme="filled"
        size="28"
        fill="#ffffff60"
        v-show="closeShow"
        @click="store.setOpenState = false"
      />
    </transition>
    <el-row :gutter="40">
      <el-col :span="12" class="left">
        <div class="logo text-hidden">
          <span class="bg">{{ siteUrl[0] }}</span>
          <span class="sm">.{{ siteUrl[1] }}</span>
        </div>
        <div class="version">
          <div class="num">v&nbsp;{{ config.version }}</div>
          <el-tooltip content="Github 源代码仓库" placement="right" :show-arrow="false">
            <github-one class="github" theme="outline" size="24" @click="jumpTo(config.github)" />
          </el-tooltip>
        </div>
        <el-card class="update">
          <template #header>
            <div class="card-header">
              <span>更新日志</span>
            </div>
          </template>
          <div class="upnote">
            <div v-for="item in upData.new" :key="item" class="uptext">
              <add-one theme="outline" size="22" />
              {{ item }}
            </div>
            <div v-for="item in upData.fix" :key="item" class="uptext">
              <bug theme="outline" size="22" />
              {{ item }}
            </div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="12" class="right">
        <div class="title">
          <setting-two theme="filled" size="28" fill="#ffffff60" />
          <span class="name">全局设置</span>
        </div>
        <Set />
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { CloseOne, SettingTwo, GithubOne, AddOne, Bug } from "@icon-park/vue-next";
import { mainStore } from "@/store";
import Set from "@/components/Set.vue";
import config from "@/config";

const store = mainStore();
const closeShow = ref(false);

// 站点链接
const siteUrl = computed(() => {
  const url = import.meta.env.VITE_SITE_URL;
  if (!url) return "imsyy.top".split(".");
  // 判断协议前缀
  if (url.startsWith("http://") || url.startsWith("https://")) {
    const urlFormat = url.replace(/^(https?:\/\/)/, "");
    return urlFormat.split(".");
  }
  return url.split(".");
});

// 更新日志
const upData = reactive({
  new: [
    "壁纸改纯外部加载，按槽位缓存秒开",
    "站点列表接入 IP / OpenList / Live2D",
    "液态玻璃卡片与按钮质感",
    "时光胶囊已过/剩余按秒校准",
  ],
  fix: [
    "修复壁纸加载时露出占位文字",
    "修复设置页移动端两列挤压",
    "修复更新日志卡片发黑",
    "移除本地壁纸依赖",
  ],
});

// 跳转源代码仓库
const jumpTo = (url) => {
  window.open(url);
};
</script>

<style lang="scss" scoped>
.set {
  position: absolute;
  top: 50%;
  left: 50%;
  -webkit-transform: translate(-50%, -50%);
  transform: translate(-50%, -50%);
  width: 80%;
  height: 80%;
  // 原来是 40% 白底，白字压上去基本看不清，观感也发灰；改成深色玻璃
  background: rgba(82, 88, 99, 0.88);
  backdrop-filter: blur(24px) saturate(150%);
  -webkit-backdrop-filter: blur(24px) saturate(150%);
  border: 1px solid rgba(255, 255, 255, 0.22);
  border-radius: 20px;
  padding: 40px;
  box-shadow:
    0 24px 60px rgba(0, 0, 0, 0.35),
    inset 0 1px 0 rgba(255, 255, 255, 0.1);

  .close {
    position: absolute;
    top: 14px;
    right: 14px;
    width: 28px;
    height: 28px;

    &:hover {
      transform: scale(1.2);
    }

    &:active {
      transform: scale(1);
    }
  }

  .el-row {
    height: 100%;
    flex-wrap: nowrap;

    .left {
      height: 100%;
      padding-left: 40px !important;
      padding-bottom: 20px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;

      .logo {
        transform: translateY(-8%);
        font-family: "Pacifico-Regular";
        padding-left: 22px;
        width: 100%;
        height: 260px;
        min-height: 140px;
        .bg {
          font-size: 5rem;
        }

        .sm {
          margin-left: 6px;
          font-size: 2rem;
        }
      }

      .version {
        display: flex;
        flex-direction: row;
        align-items: center;
        justify-content: flex-start;
        gap: 14px;

        .num {
          font-size: 2rem;
          font-family: "Pacifico-Regular";
          line-height: 1;
        }

        .github {
          width: 26px;
          height: 26px;
          cursor: pointer;

          &:hover {
            transform: scale(1.2);
          }
        }
      }

      .update {
        margin-top: 30px;
        height: 100%;
        background: rgba(255, 255, 255, 0.22) !important;
        border: 1px solid rgba(255, 255, 255, 0.3) !important;
        box-shadow:
          inset 0 1px 0 rgba(255, 255, 255, 0.16),
          0 10px 24px rgba(0, 0, 0, 0.16) !important;
        color: #ffffff !important;

        :deep(.el-card__header) {
          background: rgba(255, 255, 255, 0.1) !important;
          border-bottom: 1px solid rgba(255, 255, 255, 0.2) !important;
          color: #fff !important;
          font-weight: 600;
        }

        :deep(.el-card__body) {
          height: 100%;
          background: transparent !important;

          .upnote {
            padding: 20px;
            height: calc(100% - 56px);
            overflow-y: auto;
            color: rgba(255, 255, 255, 0.96);

            .uptext {
              display: flex;
              flex-direction: row;
              align-items: center;
              padding-bottom: 16px;

              &:nth-last-of-type(1) {
                padding: 0;
              }

              .i-icon {
                width: 22px;
                height: 22px;
                margin-right: 8px;
              }
            }
          }
        }
      }
    }

    .right {
      height: 100%;
      padding-right: 40px !important;
      display: flex;
      flex-direction: column;
      justify-content: center;

      .title {
        display: flex;
        align-items: center;
        flex-direction: row;
        font-size: 18px;
        margin-bottom: 16px;

        .i-icon {
          width: 28px;
          height: 28px;
          margin-right: 6px;
        }
      }
    }
  }
}

// 移动端：两列并排会把内容挤成一团，改成单列滚动
@media (max-width: 720px) {
  .set {
    width: 94%;
    height: 90%;
    padding: 18px 14px 22px;
    border-radius: 16px;
    overflow-y: auto;

    .close {
      top: 10px;
      right: 10px;
    }

    .el-row {
      height: auto;
      flex-wrap: wrap;
      row-gap: 14px;

      :deep(.el-col) {
        width: 100% !important;
        max-width: 100%;
        flex: 0 0 100%;
        padding: 0 !important;
      }

      .left {
        height: auto;
        padding-left: 0 !important;
        padding-bottom: 0;
        justify-content: flex-start;

        .logo {
          height: auto;
          min-height: 0;
          transform: none;
          padding-left: 0;
          text-align: center;

          .bg {
            font-size: 2.6rem;
          }

          .sm {
            font-size: 1.2rem;
          }
        }

        .version {
          justify-content: center;
          margin-top: 10px;

          .num {
            font-size: 1.4rem;
          }
        }

        .update {
          margin-top: 14px;
          height: auto;
          max-height: 40vh;

          :deep(.el-card__body) {
            height: auto;
          }

          .upnote {
            height: auto;
            max-height: 30vh;
            padding: 14px;
          }
        }
      }

      .right {
        height: auto;
        padding-right: 0 !important;
        justify-content: flex-start;
      }
    }
  }
}
</style>
