import { computed, ref } from "vue";
import { fetchHistory } from "../api/history.js";
import { formatDateKey } from "../utils/dateUtils.js";
import { normalizeTask } from "../utils/taskUtils.js";

const buildHistorySeries = (stats) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(today);
  start.setDate(today.getDate() - 179);

  const map = new Map(stats.map((item) => [item.date, item]));
  const series = [];
  for (let i = 0; i < 180; i += 1) {
    const day = new Date(start);
    day.setDate(start.getDate() + i);
    const dateKey = formatDateKey(day);
    const stat = map.get(dateKey);
    series.push({ date: dateKey, count: stat?.count ?? 0, pendingCount: stat?.pendingCount ?? 0 });
  }
  return series;
};

const appendGroups = (groups, page) => {
  const results = [...groups];
  for (const { date, tasks } of page) {
    const entries = tasks.map(normalizeTask);
    if (results.at(-1)?.date === date) {
      results[results.length - 1] = { date, tasks: [...results.at(-1).tasks, ...entries] };
    } else {
      results.push({ date, tasks: entries });
    }
  }
  return results;
};

export const useHistory = () => {
  const historyGroups = ref([]);
  const historyStats = ref([]);
  const historyLoading = ref(false);
  const historyError = ref("");
  const nextCursor = ref(null);
  let anchor = null;
  let loadedPages = 0;
  let requestId = 0;
  let retry = null;
  let initialLoad = null;

  const historySeries = computed(() => buildHistorySeries(historyStats.value || []));

  const historyMax = computed(() =>
    historySeries.value.reduce((max, item) => Math.max(max, item.count), 0)
  );

  const historyBars = computed(() => {
    const maxCount = historyMax.value || 1;
    return historySeries.value.map((item) => ({
      ...item,
      height: (item.count / maxCount) * 100,
      pendingPortion: item.count ? (item.pendingCount / item.count) * 100 : 0
    }));
  });

  const historyScale = computed(() => {
    const maxCount = historyMax.value;
    if (maxCount === 0) {
      return [{ label: "0" }];
    }
    const mid = Math.floor(maxCount / 2);
    const ticks = [maxCount];
    if (mid > 0 && mid !== maxCount) {
      ticks.push(mid);
    }
    ticks.push(0);
    return ticks.map((value) => ({ label: `${value}` }));
  });

  const requestHistory = async (action, onRetry) => {
    const id = ++requestId;
    historyLoading.value = true;
    historyError.value = "";
    try {
      const applyResult = await action();
      if (id !== requestId) return false;
      applyResult();
      return true;
    } catch (error) {
      if (id === requestId) {
        historyError.value = error.message || "Could not load History.";
        retry = onRetry;
      }
      return false;
    } finally {
      if (id === requestId) historyLoading.value = false;
    }
  };

  const loadHistory = (options = {}) => {
    const { taskId = anchor, reset = false } = options;
    if (!reset && initialLoad) return initialLoad.then(() => loadHistory(options));
    if (anchor !== taskId || (reset && loadedPages > 1)) {
      historyGroups.value = [];
      nextCursor.value = null;
      loadedPages = 0;
    }
    anchor = taskId;
    const pages = Math.max(loadedPages, 1);
    const request = requestHistory(async () => {
      const first = await fetchHistory({ taskId }).catch(error => {
        if (taskId && error.status === 404 && !reset) return fetchHistory();
        throw error;
      });
      let groups = appendGroups([], first.groups);
      let cursor = first.nextCursor;
      let count = 1;
      while (cursor && count < pages) {
        const page = await fetchHistory({ cursor });
        groups = appendGroups(groups, page.groups);
        cursor = page.nextCursor;
        count += 1;
      }
      return () => {
        historyStats.value = first.stats || [];
        historyGroups.value = groups;
        nextCursor.value = cursor;
        loadedPages = count;
        if (taskId && !groups.some(group => group.tasks.some(task => task.id === taskId))) anchor = null;
      };
    }, () => loadHistory(options));
    if (!reset) return request;
    const pending = request.finally(() => {
      if (initialLoad === pending) initialLoad = null;
    });
    initialLoad = pending;
    return pending;
  };

  const loadOlderHistory = () => {
    if (historyLoading.value || !nextCursor.value) return;
    const cursor = nextCursor.value;
    return requestHistory(async () => {
      const page = await fetchHistory({ cursor });
      return () => {
        historyGroups.value = appendGroups(historyGroups.value, page.groups);
        nextCursor.value = page.nextCursor;
        loadedPages += 1;
      };
    }, loadOlderHistory);
  };

  return {
    historyBars,
    historyError,
    historyGroups,
    historyLoading,
    hasOlderHistory: computed(() => !!nextCursor.value),
    historyScale,
    historySeries,
    loadHistory,
    loadOlderHistory,
    retryHistory: () => retry?.()
  };
};
