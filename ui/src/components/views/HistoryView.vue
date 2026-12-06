<template>
  <section ref="historyRoot" class="history-view">
    <div class="history-toolbar">
      <button class="ghost" @click="onMoveCompletedToHistory">Move completed to history</button>
    </div>
    <details v-if="historyBars.some(day => day.count > 0)" class="history-activity" :open="activityExpanded" @toggle="rememberActivity">
      <summary>Activity over time</summary>
    <div class="history-chart">
      <div v-if="historyBars.some(day => day.pendingCount)" class="chart-legend">
        <span class="chart-legend-pending">Pending move to history</span>
      </div>
      <div class="chart-area">
        <div class="chart-bars">
          <div
            v-for="day in historyBars"
            :key="day.date"
            class="chart-bar"
            :class="{ 'has-completions': day.count > 0 }"
            :style="{ height: `${day.height}%` }"
            :title="`${day.date}: ${day.count} completed · ${day.pendingCount} pending`"
          >
            <div v-if="day.pendingCount" class="chart-bar-pending" :style="{ height: `${day.pendingPortion}%` }"></div>
          </div>
        </div>
        <div class="chart-scale">
          <span v-for="tick in historyScale" :key="tick.label">{{ tick.label }}</span>
        </div>
      </div>
      <div class="chart-axis">
        <span>{{ historySeries[0]?.date }}</span>
        <span>{{ historySeries[historySeries.length - 1]?.date }}</span>
      </div>
    </div>
    </details>
    <div class="history-list">
      <div v-if="historyGroups.length === 0 && !historyLoading && !historyError" class="history-empty">No completed tasks yet.</div>
      <div v-else>
        <section v-for="group in historyGroups" :key="group.date" class="history-group">
          <h3 class="history-date">{{ group.date }}</h3>
          <div class="task-list">
            <TaskItem
              v-for="task in group.tasks"
              :key="task.id"
              :task="task"
              :read-only="true"
              :allow-toggle="true"
              :allow-delete="true"
              :focus-title-id="null"
              :focus-content-target="null"
              :highlight-id="navigationTarget?.taskId || null"
              :highlight-nonce="navigationTarget?.nonce || 0"
              :on-save="noop"
              :on-complete="onComplete"
              :on-dirty="noop"
              :on-create-below="noop"
              :on-tab-to-previous="noopAsync"
              :on-split-to-new-task="noop"
              :on-focus-prev-task-from-title="noop"
              :on-focus-next-task-from-content="noop"
              :on-delete="onDelete"
              :on-load-send-events="onLoadSendEvents"
              :on-dismiss-send-marker="onDismissSendMarker"
            />
          </div>
        </section>
      </div>
      <div v-if="historyLoading" class="history-empty" role="status">Loading History…</div>
      <div v-else-if="historyError" class="history-empty" role="status">
        {{ historyError }} <button type="button" class="ghost" @click="onRetryHistory">Retry</button>
      </div>
      <div v-else-if="hasOlderHistory" class="history-empty">
        <button type="button" class="ghost" @click="onLoadOlderHistory">Load older tasks</button>
      </div>
    </div>
  </section>
</template>

<script setup>
import { nextTick, ref, watch } from "vue";
import TaskItem from "../TaskItem.vue";

const props = defineProps({
  historyBars: {
    type: Array,
    required: true
  },
  historyScale: {
    type: Array,
    required: true
  },
  historySeries: {
    type: Array,
    required: true
  },
  historyGroups: {
    type: Array,
    required: true
  },
  historyLoading: Boolean,
  historyError: { type: String, default: "" },
  hasOlderHistory: Boolean,
  onLoadOlderHistory: { type: Function, required: true },
  onRetryHistory: { type: Function, required: true },
  onMoveCompletedToHistory: {
    type: Function,
    required: true
  },
  onComplete: {
    type: Function,
    required: true
  },
  onDelete: {
    type: Function,
    required: true
  },
  noop: {
    type: Function,
    required: true
  },
  noopAsync: {
    type: Function,
    required: true
  },
  onLoadSendEvents: { type: Function, required: true },
  onDismissSendMarker: { type: Function, required: true },
  navigationTarget: { type: Object, default: null }
});

const historyRoot = ref(null);
const activityKey = "glance:history-activity-expanded";
const activityExpanded = ref((() => {
  try { return localStorage.getItem(activityKey) !== "false"; }
  catch { return true; }
})());
const rememberActivity = (event) => {
  activityExpanded.value = event.currentTarget.open;
  try { localStorage.setItem(activityKey, String(activityExpanded.value)); }
  catch { /* The chart remains usable when storage is unavailable. */ }
};

const scrollToNavigationTarget = async (target) => {
  if (!target?.taskId) return;
  await nextTick();
  requestAnimationFrame(() => {
    const element = Array.from(historyRoot.value?.querySelectorAll?.("[data-task-id]") || [])
      .find((candidate) => candidate.dataset.taskId === target.taskId);
    element?.scrollIntoView?.({ block: "center", inline: "nearest", behavior: "smooth" });
  });
};

watch(() => {
  const target = props.navigationTarget;
  return target && props.historyGroups.some(group => group.tasks.some(task => task.id === target.taskId)) ? target : null;
}, scrollToNavigationTarget, { immediate: true });
</script>
