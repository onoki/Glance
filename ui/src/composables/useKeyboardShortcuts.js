export const useKeyboardShortcuts = (options) => {
  const activeTab = options?.activeTab;
  const searchInputRef = options?.searchInputRef;
  const dashboardColumnsRef = options?.dashboardColumnsRef;
  const onUndo = options?.onUndo;
  const onRedo = options?.onRedo;
  const onOpenSearch = options?.onOpenSearch;
  const onSelectTab = options?.onSelectTab;

  const handleGlobalShortcut = (event) => {
    if (event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.isComposing) {
      const tab = ['Dashboard', 'People', 'Search', 'History'][Number(event.key) - 1];
      if (tab && /^[1-4]$/.test(event.key)) {
        event.preventDefault();
        event.stopPropagation();
        if (onSelectTab) onSelectTab(tab);
        else activeTab.value = tab;
        return;
      }
    }
    if ((event.ctrlKey || event.metaKey) && !event.altKey) {
      const key = event.key.toLowerCase();
      if (event.target?.closest?.(".completed-note .ProseMirror") && ["z", "y", "r"].includes(key)) {
        // The archived note's editor owns its text history.
        if (key === "r") event.preventDefault();
        return;
      }
      if (key === "z" && !event.shiftKey) {
        event.preventDefault();
        event.stopPropagation();
        onUndo?.();
        return;
      }
      if (key === "r" || key === "y" || (key === "z" && event.shiftKey)) {
        event.preventDefault();
        event.stopPropagation();
        onRedo?.();
        return;
      }
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "f") {
      const target = event.target;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || target?.isContentEditable) {
        return;
      }
      if (target?.closest?.(".ProseMirror")) {
        return;
      }
      event.preventDefault();
      if (onOpenSearch) onOpenSearch();
      else activeTab.value = "Search";
      queueMicrotask(() => {
        searchInputRef.value?.focus();
      });
    }
  };

  const handleDashboardWheel = (event) => {
    if (!event || activeTab.value !== "Dashboard") {
      return;
    }
    if (event.__glanceHorizontalHandled) {
      return;
    }
    const container = dashboardColumnsRef.value || document.querySelector(".dashboard-columns");
    if (!container) {
      return;
    }
    const deltaX = typeof event.deltaX === "number" ? event.deltaX : 0;
    const deltaY = typeof event.deltaY === "number" ? event.deltaY : 0;
    const legacyDeltaX = typeof event.wheelDeltaX === "number" ? -event.wheelDeltaX : 0;
    const legacyDeltaY = typeof event.wheelDeltaY === "number" ? -event.wheelDeltaY : 0;
    let horizontalDelta = deltaX !== 0 ? deltaX : (legacyDeltaX !== 0 ? legacyDeltaX : 0);
    if (horizontalDelta === 0 && event.shiftKey) {
      horizontalDelta = deltaY !== 0 ? deltaY : legacyDeltaY;
    }
    if (horizontalDelta === 0) {
      return;
    }
    const maxScrollLeft = container.scrollWidth - container.clientWidth;
    if (maxScrollLeft <= 0) {
      return;
    }
    event.__glanceHorizontalHandled = true;
    event.preventDefault();
    container.scrollLeft = Math.min(
      maxScrollLeft,
      Math.max(0, container.scrollLeft + horizontalDelta)
    );
  };

  return {
    handleDashboardWheel,
    handleGlobalShortcut
  };
};
