<template>
  <div class="app-shell">
    <header class="top-nav" :class="{ 'helper-window-nav': isHelperWindow, 'desktop-title-bar': customTitleBar }">
      <nav class="tabs" aria-label="Main navigation">
        <button
          v-for="tab in tabs"
          :key="tab"
          class="tab"
          :class="{ active: activeTab === tab }"
          :disabled="startupSafety.recoveryMode && tab !== 'Settings'"
          :title="`${tab} (Alt+${tabs.indexOf(tab) + 1})`"
          :aria-keyshortcuts="`Alt+${tabs.indexOf(tab) + 1}`"
          @click="selectTab(tab)"
        >
          <span class="pixel-text">{{ tab }}</span>
        </button>
      </nav>
      <div
        v-if="customTitleBar" class="title-drag-region"
        title="Drag to move the window. Double-click to maximize or restore."
        @pointerdown="beginTitleDrag" @pointermove="moveTitleDrag" @pointerup="endTitleDrag"
        @pointercancel="endTitleDrag" @lostpointercapture="endTitleDrag"
        @dblclick.prevent="runWindowCommand('toggleMaximize')"
        @contextmenu.prevent="runWindowCommand('menu')"
      >
        <span v-if="isHelperWindow" class="helper-window-badge" title="Helper window — closing this window leaves the other Glance windows open.">Helper window</span>
      </div>
      <div class="brand">
        <span v-if="isHelperWindow && !customTitleBar" class="helper-window-badge" title="Helper window — closing this window leaves the other Glance windows open.">Helper window</span>
        <ZoomControls />
        <button
          class="tab header-icon-button" type="button" :class="{ active: privacyEnabled }" :aria-pressed="privacyEnabled"
          :disabled="!canTogglePrivacy"
          :aria-label="canTogglePrivacy ? (privacyEnabled ? 'Turn privacy off' : 'Turn privacy on') : 'Privacy mode'"
          :title="privacyTooltip"
          @click="privacyMode = !privacyMode"
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true"><rect x="3" y="7" width="10" height="8" rx="1" /><path :d="privacyEnabled ? 'M5 7V4a3 3 0 0 1 6 0v3' : 'M5 7V4a3 3 0 0 1 6 0'" /></svg>
        </button>
        <button class="tab header-icon-button" :class="{ active: activeTab === 'Settings' }" type="button" aria-label="Settings" title="Settings" :aria-pressed="activeTab === 'Settings'" @click="selectTab('Settings')">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="m9 3 1-2h4l1 2 2 1 2-1 3 3-1 2 1 2 2 1v4l-2 1-1 2 1 2-3 3-2-1-2 1-1 2h-4l-1-2-2-1-2 1-3-3 1-2-1-2-2-1v-4l2-1 1-2-1-2 3-3 2 1z" transform="translate(1 0) scale(.9)" /><circle cx="12" cy="12" r="3" /></svg>
        </button>
        <button class="tab new-window-tab header-icon-button" type="button" aria-label="New window" title="Open another view of these notes" @click="openNewWindow">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true"><path d="M5 3V1h10v10h-2M1 5h10v10H1zM3 8h6" /></svg>
        </button>
      </div>
      <div v-if="customTitleBar" class="window-caption-buttons" role="group" aria-label="Window controls" :style="{ zoom: captionScale }">
        <button type="button" aria-label="Minimize window" title="Minimize window" @click="runWindowCommand('minimize')">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" aria-hidden="true"><path d="M1 6.5h10" /></svg>
        </button>
        <button type="button" :aria-label="maximizeLabel" :title="maximizeLabel" @click="runWindowCommand('toggleMaximize')">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" aria-hidden="true"><path :d="maximized ? 'M3.5 3.5v-2h7v7h-2M1.5 3.5h7v7h-7z' : 'M1.5 1.5h9v9h-9z'" /></svg>
        </button>
        <button type="button" class="window-close-button" aria-label="Close window" title="Close window" @click="runWindowCommand('close')">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" aria-hidden="true"><path d="m1.5 1.5 9 9m0-9-9 9" /></svg>
        </button>
      </div>
    </header>

    <main class="content">
      <div v-if="visibleWarnings.length" class="warning-banner">
        <div v-for="warning in visibleWarnings" :key="warning.id" class="warning-item">
          <span>{{ warning.message }}</span>
          <button class="warning-dismiss" @click="dismissWarning(warning.id)">Dismiss</button>
        </div>
      </div>
      <div v-if="searchReturnContext && activeTab !== 'Search'" class="search-return-bar">
        <span>Opened from Search</span>
        <button type="button" class="ghost" @click="returnToSearch">← Back to search</button>
      </div>
      <DashboardView
        v-if="activeTab === 'Dashboard'"
        v-model:dashboard-columns-ref="dashboardColumnsRef"
        :new-tasks="newTasks"
        :main-categories="mainCategories"
        :maximized-category-id="maximizedCategoryId"
        :is-dashboard-dragging="isDashboardDragging"
        :get-task-item-bindings="getTaskItemBindings"
        :category-week-groups="categoryWeekGroups"
        :is-planning-week-category="isPlanningWeekCategory"
        :on-move-new-to-main="moveNewToMain"
        :on-toggle-maximize="toggleMaximizeColumn"
        :on-drop-on-category="dropOnCategoryFromView"
        :on-drop-on-weekday="dropOnWeekdayFromView"
        :drag-over-day="dragOverDay"
        :on-drag-over-weekday="setWeekdayDragOver"
        :on-drag-leave-weekday="clearWeekdayDragOver"
        :on-create-day-task="createDayTask"
        :on-create-category-task="createCategoryTask"
        :on-pointer-down="handleDashboardPointerDown"
        :on-pointer-move="handleDashboardPointerMove"
        :on-pointer-up="handleDashboardPointerUp"
        :on-create-new-task="createNewTaskFromEmpty"
      />

      <HistoryView
        v-else-if="activeTab === 'History'"
        :history-bars="historyBars"
        :history-scale="historyScale"
        :history-series="historySeries"
        :history-groups="historyGroups"
        :history-loading="historyLoading"
        :history-error="historyError"
        :has-older-history="hasOlderHistory"
        :on-load-older-history="loadOlderHistory"
        :on-retry-history="retryHistory"
        :on-move-completed-to-history="moveCompletedToHistory"
        :on-reopened="loadHistory"
        :on-delete="deleteTask"
        :on-load-send-events="loadTaskSendEvents"
        :on-dismiss-send-marker="dismissSendMarker"
        :navigation-target="historyNavigationTarget"
      />

      <PeopleView
        v-else-if="activeTab === 'People'"
        ref="peopleViewRef"
        :task-history="peopleTaskHistory"
        :navigation-target="peopleNavigationTarget"
        @directory-change="peopleDirectory = $event"
      />

      <SearchView
        v-else-if="activeTab === 'Search'"
        v-model:search-query="searchQuery"
        :search-results="searchResults"
        :has-searched="hasSearched"
        :is-searching="isSearching"
        :on-search-tasks="searchTasks"
        :search-input-ref="element => searchInputRef = element"
        :noop="noop"
        :noop-async="noopAsync"
        :on-open-source="openSearchSource"
        :navigation-target="searchNavigationTarget"
      />

      <SettingsView
        v-else-if="activeTab === 'Settings'"
        :is-backing-up="isBackingUp"
        :is-reindexing="isReindexing"
        :backup-status="backupStatus"
        :reindex-status="reindexStatus"
        :maintenance-status="maintenanceStatus"
        :app-version="appVersion"
        :is-resetting-recurrence="isResettingRecurrence"
        :recurrence-status="recurrenceStatus"
        :on-backup-now="backupNow"
        :on-reindex-search="reindexSearch"
        :on-reset-recurrence="resetRecurrenceGeneration"
        :on-prepare-data-action="prepareAllWindows"
        :on-pick-backup-folder="pickBackupFolder"
        :on-restart-for-restore="restartForPendingRestore"
      />

      <section v-else class="placeholder">
        <h2>{{ activeTab }}</h2>
        <p>This section will be implemented in the next iteration.</p>
      </section>
    </main>
    <div v-if="actionFeedback || saveSummary.dirty || saveSummary.saving || saveSummary.failures.length || taskClipboard.selected.value.size" class="workspace-feedback" role="status">
      <span v-if="saveSummary.failures.length">{{ saveSummary.failures.length }} task(s) need saving — see the task warning.</span>
      <span v-else-if="saveSummary.saving">Saving…</span>
      <span v-else-if="saveSummary.dirty">Unsaved changes</span>
      <span v-if="taskClipboard.selected.value.size">{{ taskClipboard.selected.value.size }} selected · Drag to reorder · {{ activeTab === 'Dashboard' ? 'Move or Send' : 'Send' }} from task actions · Ctrl+C copy · Ctrl+X cut · Esc cancel</span>
      <span v-if="actionFeedback">{{ actionFeedback.text }}</span>
      <button v-if="actionFeedback?.undo && actionFeedback.canUndo()" type="button" @click="undoFeedback">Undo</button>
      <button v-if="actionFeedback" type="button" aria-label="Dismiss notification" @click="dismissAction">×</button>
    </div>
  </div>
</template>

<script setup>
import { installExternalLinkActivation } from "./utils/externalLinkActivation.js";
import { installDayRollover } from "./utils/dayRollover.js";
import { installPrivacy, privacyMode, privacyPresentationKey, revealPrivateTask } from "./composables/usePrivacy.js";
import { formatDateKey } from "./utils/dateUtils.js";
import { useWindowRole } from "./composables/useWindowRole.js";
import ZoomControls from "./components/ZoomControls.vue";
import { taskClipboard } from './services/taskClipboard.js';
import { actionFeedback, dismissAction } from './services/actionFeedback.js';
import { flushAllSaves, subscribeToSaveSummary } from './services/saveCoordinator.js';
import { createTaskClipboardAdapter } from './services/taskClipboardAdapter.js';
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref, watch } from "vue";
import { moveCompletedToHistory as apiMoveCompletedToHistory } from "./api/tasks.js";
import DashboardView from "./components/views/DashboardView.vue";
import HistoryView from "./components/views/HistoryView.vue";
import SearchView from "./components/views/SearchView.vue";
import SettingsView from "./components/views/SettingsView.vue";
import PeopleView from "./components/views/PeopleView.vue";
import { fetchPeople } from "./api/people.js";
import { dismissTaskSendMarker, fetchTaskSendEvents, sendTaskCopies } from "./api/taskSend.js";
import { categoryWeekGroups, isPlanningWeekCategory } from "./utils/categoryUtils.js";
import { emptyContentDoc, emptyTitleDoc } from "./utils/taskUtils.js";
import { DASHBOARD_NEW_PAGE } from "./utils/pageConstants.js";
import { useHistory } from "./composables/useHistory.js";
import { useMaintenance } from "./composables/useMaintenance.js";
import { useSearch } from "./composables/useSearch.js";
import { useDashboardData } from "./composables/useDashboardData.js";
import { useDashboardDrag } from "./composables/useDashboardDrag.js";
import { useKeyboardShortcuts } from "./composables/useKeyboardShortcuts.js";
import { resolveSearchDestination } from "./utils/searchNavigation.js";
import { fetchStartupSafety } from "./api/dataSafety.js";
import {
  installDesktopLifecycle,
  openNewGlanceWindow,
  pickBackupFolder,
  prepareAllWindows,
  restartForPendingRestore
} from "./services/desktopLifecycle.js";

const tabs = ["Dashboard", "People", "Search", "History"];
const activeTab = ref("Dashboard");
const { isHelperWindow, customTitleBar, maximized, captionScale, runWindowCommand, beginTitleDrag, moveTitleDrag, endTitleDrag } = useWindowRole();
const maximizeLabel = computed(() => maximized.value ? "Restore window" : "Maximize window");
const canTogglePrivacy = computed(() => activeTab.value === "Dashboard" || activeTab.value === "People");
const privacyEnabled = computed(() => !canTogglePrivacy.value || privacyMode.value);
provide(privacyPresentationKey, privacyEnabled);
const privacyTooltip = computed(() => {
  if (!canTogglePrivacy.value) return "Privacy mode can be changed in Dashboard and People.";
  return privacyEnabled.value ? "Show private subcontent in Dashboard and People" : "Protect private subcontent";
});
const peopleDirectory = ref({ people: [], tags: [] });
const searchReturnContext = ref(null);
const searchNavigationTarget = ref(null);
const historyNavigationTarget = ref(null);
const peopleNavigationTarget = ref(null);
const startupSafety = ref({ healthy: true, recoveryMode: false, message: "" });
let navigationNonce = 0;
let removeDesktopLifecycle = null;

const dashboardColumnsRef = ref(null);
const peopleViewRef = ref(null);

const {
  hasSearched,
  isSearching,
  searchInputRef,
  searchQuery,
  searchResults,
  searchTasks
} = useSearch();

const {
  hasOlderHistory,
  historyBars,
  historyError,
  historyGroups,
  historyLoading,
  historyScale,
  historySeries,
  loadHistory,
  loadOlderHistory,
  retryHistory
} = useHistory();

const {
  appVersion,
  backupNow,
  backupStatus,
  dismissWarning,
  isBackingUp,
  isReindexing,
  isResettingRecurrence,
  loadMaintenanceStatus,
  loadVersion,
  loadWarnings,
  maintenanceStatus,
  recurrenceStatus,
  reindexSearch,
  reindexStatus,
  resetRecurrenceGeneration,
  visibleWarnings
} = useMaintenance();

let removeTaskClipboard;
let removeExternalLinks;
let removePrivacy;
let removeDayRollover;
const peopleTaskHistory = { undo: [], redo: [] };
const saveSummary = ref({ dirty: 0, saving: 0, failures: [] });
const unsubscribeSaves = subscribeToSaveSummary(value => { saveSummary.value = value; });
const undoFeedback = async () => {
  const feedback = actionFeedback.value;
  if (!feedback?.undo || !feedback.canUndo()) return;
  try { await feedback.undo(); dismissAction(); }
  catch (error) { window.alert(error?.message || 'Could not undo the action.'); }
};
const noop = () => {};
const noopAsync = async () => false;

onMounted(async () => {
  removeDesktopLifecycle = installDesktopLifecycle();
  removeExternalLinks = installExternalLinkActivation();
  removePrivacy = installPrivacy();
  removeTaskClipboard = taskClipboard.install(() => activeTab.value === 'Dashboard'
    ? { adapter: dashboardClipboard, snapshot: () => ({ page: 'dashboard:new', position: 0 }) }
    : activeTab.value === 'People' ? peopleViewRef.value?.clipboardTarget?.() : null);
  try {
    startupSafety.value = await fetchStartupSafety();
  } catch {
    startupSafety.value = { healthy: true, recoveryMode: false, message: "" };
  }
  if (startupSafety.value.recoveryMode) {
    activeTab.value = "Settings";
  } else {
    await loadDashboard();
    await loadPeopleDirectory();
  }
  await loadWarnings();
  await loadMaintenanceStatus();
  await loadVersion();
  maintenanceTimer = setTimeout(() => {
    loadMaintenanceStatus();
  }, 2500);
  if (!startupSafety.value.recoveryMode) {
    initDayKey();
    pollTimer = setInterval(pollChanges, 750);
    removeDayRollover = installDayRollover(handleDayTick);
  }

  window.addEventListener("keydown", handleGlobalShortcut, true);
  window.addEventListener("wheel", handleDashboardWheel, wheelOptions);
  window.addEventListener("mousewheel", handleDashboardWheel, wheelOptions);
  document.addEventListener("wheel", handleDashboardWheel, wheelOptions);
  document.addEventListener("mousewheel", handleDashboardWheel, wheelOptions);
});

onBeforeUnmount(() => {
  unsubscribeSaves();
  removeTaskClipboard?.();
  removeExternalLinks?.();
  removePrivacy?.();
  removeDayRollover?.();
  removeDesktopLifecycle?.();
  removeDesktopLifecycle = null;
  if (pollTimer) {
    clearInterval(pollTimer);
  }
  if (maintenanceTimer) {
    clearTimeout(maintenanceTimer);
  }
  window.removeEventListener("keydown", handleGlobalShortcut, true);
  window.removeEventListener("wheel", handleDashboardWheel, wheelOptions);
  window.removeEventListener("mousewheel", handleDashboardWheel, wheelOptions);
  document.removeEventListener("wheel", handleDashboardWheel, wheelOptions);
  document.removeEventListener("mousewheel", handleDashboardWheel, wheelOptions);
});

watch(activeTab, () => {
  revealPrivateTask(null); // a task in the previous tab no longer owns focus
});

const {
  newTasks,
  mainTasks,
  recordClipboard,
  maximizedCategoryId,
  focusTaskId,
  focusContentTarget,
  highlightTaskId,
  highlightNonce,
  mainCategories,
  loadDashboard,
  navigateToTask: navigateToDashboardTask,
  createTaskBelow,
  undo,
  redo,
  saveTask,
  deleteTask,
  toggleComplete,
  moveNewToMain,
  setTaskCategory,
  changeTaskGroup,
  applyTaskAction,
  setTaskRecurrence,
  splitSubcontentToNewTask,
  splitTitleToNewTask,
  moveTaskToPrevious,
  mergeTaskToPrevious,
  mergeTaskWithNext,
  navigateHorizontal,
  focusPrevTaskFromTitle,
  focusNextTaskFromContent,
  handleDirtyChange,
  applyTaskMove,
  applyTaskMoves,
  findTaskById,
  getCategoryTasks,
  taskGroupRows,
  createTask,
  undoSignal,
  pollChanges,
  handleDayTick,
  initDayKey
} = useDashboardData({
  activeTab,
  dashboardColumnsRef,
  loadHistory,
  loadMaintenanceStatus,
  loadWarnings
});

const clearSourceNavigation = () => {
  searchReturnContext.value = null;
  searchNavigationTarget.value = null;
  historyNavigationTarget.value = null;
  peopleNavigationTarget.value = null;
};

const selectTab = async (tab) => {
  if (taskClipboard.busy.value) return;
  if (startupSafety.value.recoveryMode && tab !== "Settings") {
    return;
  }
  const enteringHistory = tab === "History" && (activeTab.value !== tab || searchReturnContext.value);
  if ((tab !== activeTab.value || enteringHistory)
    && (activeTab.value === "History" || activeTab.value === "People")
    && (saveSummary.value.dirty || saveSummary.value.saving)
    && !(await flushAllSaves()).ok) return;
  clearSourceNavigation();
  activeTab.value = tab;
  if (enteringHistory) loadHistory({ taskId: null, reset: true });
  if (tab === "Search") nextTick(() => searchInputRef.value?.focus());
};

const openNewWindow = () => {
  if (!openNewGlanceWindow()) {
    window.alert("Glance could not open another window.");
  }
};


const openSearchSource = async (result) => {
  const destination = resolveSearchDestination(result?.task);
  if (!destination) {
    window.alert("This search result no longer has a view that Glance can open.");
    return;
  }

  const nonce = ++navigationNonce;
  searchReturnContext.value = { taskId: destination.taskId };
  searchNavigationTarget.value = null;
  historyNavigationTarget.value = null;
  peopleNavigationTarget.value = null;
  activeTab.value = destination.tab;
  await nextTick();

  try {
    if (destination.tab === "Dashboard") {
      const found = await navigateToDashboardTask(destination.taskId);
      if (!found) window.alert("The task is no longer visible on the Dashboard.");
      return;
    }
    if (destination.tab === "History") {
      if (nonce !== navigationNonce || activeTab.value !== "History" || !searchReturnContext.value) return;
      historyNavigationTarget.value = { taskId: destination.taskId, nonce };
      await loadHistory({ taskId: destination.taskId, reset: true });
      return;
    }
    peopleNavigationTarget.value = { ...destination, nonce };
  } catch (error) {
    window.alert(error instanceof Error ? error.message : "Glance could not open the search result.");
  }
};

const returnToSearch = async () => {
  if (!(await flushAllSaves()).ok) return;
  const taskId = searchReturnContext.value?.taskId;
  historyNavigationTarget.value = null;
  peopleNavigationTarget.value = null;
  activeTab.value = "Search";
  await nextTick();
  searchNavigationTarget.value = taskId
    ? { taskId, nonce: ++navigationNonce }
    : null;
  searchReturnContext.value = null;
};

watch(focusTaskId, (id) => {
  if (!id) {
    return;
  }
  setTimeout(() => {
    if (focusTaskId.value === id) {
      focusTaskId.value = null;
    }
  }, 0);
});

watch(focusContentTarget, (target) => {
  if (!target) {
    return;
  }
  setTimeout(() => {
    if (focusContentTarget.value === target) {
      focusContentTarget.value = null;
    }
  }, 0);
});

const {
  dragOver,
  dragOverDay,
  setWeekdayDragOver,
  clearWeekdayDragOver,
  isDashboardDragging,
  startDrag,
  endDrag,
  dropOnTask,
  dropOnCategoryFromView,
  dropOnWeekdayFromView,
  setDragOver,
  clearDragOver,
  handleDashboardPointerDown,
  handleDashboardPointerMove,
  handleDashboardPointerUp
} = useDashboardDrag({
  activeTab,
  dashboardColumnsRef,
  getCategoryTasks,
  taskGroupRows,
  findTaskById,
  applyTaskMove,
  applyTaskMoves
});

const dashboardClipboard = createTaskClipboardAdapter({
  tasks: () => [...newTasks.value, ...mainTasks.value], groupRows: taskGroupRows, record: recordClipboard, refresh: loadDashboard
});
const dashboardHistory = async (operation) => {
  try { await operation(); } catch (error) { window.alert(error.message); }
};

const { handleDashboardWheel, handleGlobalShortcut } = useKeyboardShortcuts({
  activeTab,
  searchInputRef,
  dashboardColumnsRef,
  onOpenSearch: () => selectTab("Search"),
  onSelectTab: selectTab,
  onUndo: () => activeTab.value === "People" ? peopleViewRef.value?.undo?.() : dashboardHistory(undo),
  onRedo: () => activeTab.value === "People" ? peopleViewRef.value?.redo?.() : dashboardHistory(redo)
});

let pollTimer = null;
let maintenanceTimer = null;
const wheelOptions = { passive: false, capture: true };

const isLastTaskId = (task, list) => {
  if (!list || list.length === 0) {
    return false;
  }
  return list[list.length - 1]?.id === task.id;
};

const getTaskItemBindings = (task, list, options) => ({
  task,
  onSetCategory: setTaskCategory,
  onChangeGroup: changeTaskGroup,
  onTaskAction: applyTaskAction,
  groupRows: options.groupRows ?? list,
  showRecurrenceControls: options.showRecurrenceControls,
  onSetRecurrence: setTaskRecurrence,
  draggable: true,
  isLastInCategory: isLastTaskId(task, list),
  isDropTarget: dragOver.value.id === task.id,
  dropPosition: dragOver.value.position,
  categoryId: options.categoryId,
  dragCategoryId: options.dragCategoryId,
  onDragStart: startDrag,
  onDragEnd: endDrag,
  onDrop: dropOnTask,
  onDragOver: setDragOver,
  onDragLeave: clearDragOver,
  clipboardAdapter: dashboardClipboard,
  focusTitleId: focusTaskId.value,
  focusContentTarget: focusContentTarget.value,
  undoSignal: undoSignal.value,
  highlightId: highlightTaskId.value,
  highlightNonce: highlightNonce.value,
  onSave: saveTask,
  onComplete: toggleComplete,
  onDirty: handleDirtyChange,
  onCreateBelow: createTaskBelow,
  onSplitTitleToNewTask: splitTitleToNewTask,
  onTabToPrevious: moveTaskToPrevious,
  onMergeToPrevious: mergeTaskToPrevious,
  onMergeWithNext: mergeTaskWithNext,
  onSplitToNewTask: splitSubcontentToNewTask,
  onNavigateHorizontal: navigateHorizontal,
  onFocusPrevTaskFromTitle: focusPrevTaskFromTitle,
  onFocusNextTaskFromContent: focusNextTaskFromContent,
  onDelete: deleteTask,
  sendPeople: peopleDirectory.value.people.filter((person) => !person.archivedAt),
  sendTags: peopleDirectory.value.tags,
  onSendToPeople: sendTaskCopies,
  onLoadSendEvents: loadTaskSendEvents,
  onDismissSendMarker: dismissSendMarker
});

const loadPeopleDirectory = async () => {
  try { peopleDirectory.value = await fetchPeople(false); }
  catch { peopleDirectory.value = { people: [], tags: [] }; }
};

const loadTaskSendEvents = (task) => fetchTaskSendEvents(task.id);
const dismissSendMarker = async (task) => {
  const response = await dismissTaskSendMarker(task.id);
  task.sendMarkerVisible = false;
  return response;
};

const toggleMaximizeColumn = (categoryId) => {
  maximizedCategoryId.value = maximizedCategoryId.value === categoryId ? null : categoryId;
};

const createCategoryTask = async (categoryId) => {
  const newId = await createTask("dashboard:main", emptyTitleDoc(), emptyContentDoc(), Date.now(), categoryId);
  focusTaskId.value = newId;
};

const createDayTask = (date) => createCategoryTask(`day-${date instanceof Date ? formatDateKey(date) : date}`);

const createNewTaskFromEmpty = async (initialText = "") => {
  const title = initialText ? initialText : emptyTitleDoc();
  const newId = await createTask(
    DASHBOARD_NEW_PAGE,
    title,
    emptyContentDoc(),
    Date.now()
  );
  focusTaskId.value = newId;
};

const moveCompletedToHistory = async () => {
  if (!(await flushAllSaves()).ok) return;
  await apiMoveCompletedToHistory();
  await loadDashboard();
  if (activeTab.value === "History") {
    await loadHistory();
  }
};
</script>

<style src="./styles/app.css"></style>
<style src="./styles/controls.css"></style>
<style src="./styles/surfaces.css"></style>






