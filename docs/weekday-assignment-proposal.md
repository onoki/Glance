# Weekday assignment

This week, Next week and In two weeks are grouped Monday through Sunday.

- The task Move menu includes compact Mo–Su rows below all three planning weeks. Tooltips show dates and the assigned date is marked. Past days are disabled. Moving preserves task text and supports Undo.
- This week remains visible even when empty. Today and remaining days have compact empty headers that accept task drops, including from New tasks. Past headers remain only while they have visible tasks. Existing unfinished tasks retain their scheduled dates; nothing is automatically postponed.
- Each current/upcoming header has a small + button that creates an empty task directly on that date and focuses its title. There are no large blank insertion areas for each day.
- A drop on a visible day uses that date for every selected task, including when the pointer is over a selected row on that day. Past weekdays accept drops while their headers are visible. The Move picker and add button still disable past dates.
- When a selection includes part of a bracket, the tasks that move out of it detach as part of the same undoable move. Dragging a fully selected bracket also carries any other selected tasks. A menu move keeps the current column maximized, including New tasks and columns emptied while a Dashboard refresh overlaps the move.
- Empty current/upcoming days show a red insertion line while a whole task is dragged over them. The line occupies no layout space and clears on leaving, dropping or cancelling; text/image drags do not show it.
- The full space between weekday heading texts belongs to the preceding day, including CSS margins, flex gaps and the next header's leading blank space. Capture background drags and drops at the planning column and resolve the last heading above the pointer. Task rows retain their midpoint-based reorder targets.
- Next week and In two weeks remain visible when empty. Both start with **Unassigned**, followed by weekdays with dates. Selecting either week name in the Move menu, dropping on its column header, or adding in its Unassigned section schedules only the week. The stored `week:YYYY-MM-DD` value uses that week's Monday as its identifier and stays unchanged through rollover. This week shows Unassigned while it has unassigned tasks. Existing date assignments, including Monday, retain their weekday.

Enter-created adjacent tasks, middle-title splits, and promoted subcontent inherit the source task's scheduled day or unassigned week, including when editing an older task.

Regression coverage: categoryUtils.test.js (Wednesday, weekends and rollover), weekdayDrag.test.js (visible and hidden past days, selected drop targets, and group detachment), useDashboardData.test.js (dated creation, persisted moves, maximized columns, and Undo/Redo).
