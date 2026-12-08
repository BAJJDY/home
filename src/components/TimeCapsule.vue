<template>
  <div class="time-capsule">
    <div class="title">
      <hourglass-full theme="two-tone" size="24" :fill="['#efefef', '#00000020']" />
      <span>时光胶囊</span>
    </div>
    <div class="capsule-item">
      <div class="item-header">
        <span class="text">{{ timeData.day.label }}</span>
        <span class="remain">{{ timeData.day.remain }}</span>
      </div>
      <el-progress :text-inside="true" :stroke-width="18" :percentage="timeData.day.pass" color="#00d4aa" />
    </div>
    <div class="capsule-item">
      <div class="item-header">
        <span class="text">{{ timeData.week.label }}</span>
        <span class="remain">{{ timeData.week.remain }}</span>
      </div>
      <el-progress :text-inside="true" :stroke-width="18" :percentage="timeData.week.pass" color="#00a8e8" />
    </div>
    <div class="capsule-item">
      <div class="item-header">
        <span class="text">{{ timeData.month.label }}</span>
        <span class="remain">{{ timeData.month.remain }}</span>
      </div>
      <el-progress :text-inside="true" :stroke-width="18" :percentage="timeData.month.pass" color="#ff6b6b" />
    </div>
    <div class="capsule-item">
      <div class="item-header">
        <span class="text">{{ timeData.year.label }}</span>
        <span class="remain">{{ timeData.year.remain }}</span>
      </div>
      <el-progress :text-inside="true" :stroke-width="18" :percentage="timeData.year.pass" color="#ffd166" />
    </div>
    <div v-if="siteStart && store.siteStartShow" class="capsule-item site-info">
      <span class="text" v-html="startDateText" />
    </div>
  </div>
</template>

<script setup>
import { HourglassFull } from "@icon-park/vue-next";
import {
  getTimeCapsule,
  siteDateStatistics,
  parseSiteStart,
} from "@/utils/getTime.js";
import { mainStore } from "@/store";
const store = mainStore();

// 进度条数据
const timeData = ref(getTimeCapsule());

// 建站时间：用 parseSiteStart 解析，避免 Safari 把 "2026-06-03 23:12:51" 判成 Invalid Date
const siteStart = parseSiteStart(import.meta.env.VITE_SITE_START);
// 首屏就显示"本站已经苟活了 X 天"，不再等第一次 setInterval
const startDateText = ref(siteStart ? siteDateStatistics(siteStart) : "");

const update = () => {
  timeData.value = getTimeCapsule();
  if (siteStart) startDateText.value = siteDateStatistics(siteStart);
};

const timeInterval = ref(null);

onMounted(() => {
  update();
  timeInterval.value = setInterval(update, 1000);
});

onBeforeUnmount(() => {
  clearInterval(timeInterval.value);
});
</script>

<style lang="scss" scoped>
.time-capsule {
  width: 100%;
  .title {
    display: flex;
    flex-direction: row;
    align-items: center;
    margin: 0.2rem 0 1.5rem;
    font-size: 1.1rem;
    .i-icon {
      display: flex;
      justify-content: center;
      align-items: center;
      margin-right: 6px;
    }
  }
  .capsule-item {
    margin-bottom: 1rem;
    &:last-child {
      margin-bottom: 0;
    }
    .item-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 0.5rem;
      .text {
        flex: 1;
        min-width: 0;
        font-size: 0.95rem;
        opacity: 0.9;
      }
      .remain {
        // 窄屏下「还剩 5 小时 30 分」不能折行，保持右对齐一行
        margin-left: 8px;
        white-space: nowrap;
        font-size: 0.85rem;
        opacity: 0.78;
        font-style: italic;
      }
    }
  }
  .site-info {
    margin-top: 1.5rem;
    padding-top: 1rem;
    border-top: 1px solid rgba(255, 255, 255, 0.14);
    text-align: center;
    .text {
      font-size: 0.9rem;
      opacity: 0.8;
    }
  }
}
</style>
