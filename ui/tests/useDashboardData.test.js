import assert from "node:assert/strict";
import { shouldDeleteEmptyOnComplete } from "../src/utils/taskCompletionUtils.js";

const emptyDoc = { type: "doc", content: [{ type: "paragraph" }] };
const textDoc = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "hi" }] }] };

assert.equal(
  shouldDeleteEmptyOnComplete({ completedAt: null, title: emptyDoc, content: emptyDoc }),
  true
);
assert.equal(
  shouldDeleteEmptyOnComplete({ completedAt: Date.now(), title: emptyDoc, content: emptyDoc }),
  false
);
assert.equal(
  shouldDeleteEmptyOnComplete({ completedAt: null, title: textDoc, content: emptyDoc }),
  false
);
assert.equal(
  shouldDeleteEmptyOnComplete({ completedAt: null, title: emptyDoc, content: textDoc }),
  false
);

const { useDashboardData } = await import('../src/composables/useDashboardData.js');
const doc = text => ({type:'doc',content:[{type:'paragraph',content:[{type:'text',text}]}]});
const rows = ['First task','Second task'].map((text,index)=>({id:String(index),page:'dashboard:new',title:doc(text),content:emptyDoc,position:index,updatedAt:1,completedAt:null}));
const originalFetch = globalThis.fetch;
const originalDocument = globalThis.document;
const originalFrame = globalThis.requestAnimationFrame;
globalThis.document = { querySelector: () => null, querySelectorAll: () => [] };
globalThis.requestAnimationFrame = callback => callback();
const removedRows=new Map();
const batchWrites = [];
let afterMoveWrite = null;
const updateRow = (row, payload) => {
  assert.equal(payload.baseUpdatedAt, row.updatedAt, 'update must use the current revision');
  Object.assign(row, payload, {updatedAt:row.updatedAt+1});
  return {updatedAt:row.updatedAt};
};
globalThis.fetch = async (path,request) => {
  if (path === '/api/dashboard') {
    const page = name => structuredClone(rows.filter(row => row.page === name).sort((left, right) => left.position - right.position));
    return { ok: true, json: async () => ({ newTasks: page('dashboard:new'), mainTasks: page('dashboard:main') }) };
  }
  if(path.endsWith('/restore')) {
    const id=path.split('/')[3];const restored=removedRows.get(id);
    assert.ok(restored); restored.updatedAt++; rows.push(restored); removedRows.delete(id);
    return {ok:true,json:async()=>({updatedAt:restored.updatedAt})};
  }
  if (path === '/api/tasks' && request.method === 'POST') {
    const payload = JSON.parse(request.body);
    const id = `created-${rows.length}`;
    rows.push({ ...payload, id, updatedAt: 1, completedAt: null });
    return {ok:true,json:async()=>({taskId:id,updatedAt:1})};
  }
  if (path === '/api/tasks/batch' && request.method === 'PUT') {
    const updates = JSON.parse(request.body);
    batchWrites.push(updates.map(({ taskId }) => taskId));
    const responses = updates.map(({ taskId, update, delete: deleted }) => {
      const row = rows.find(row => row.id === taskId);
      if (!deleted) return updateRow(row, update);
      assert.equal(row.updatedAt, update.baseUpdatedAt);
      removedRows.set(row.id, structuredClone(row));
      rows.splice(rows.indexOf(row), 1);
      return { updatedAt: row.updatedAt + 1 };
    });
    await afterMoveWrite?.();
    return { ok: true, json: async () => responses };
  }
  const row=rows.find(row=>path.split('?')[0]===`/api/tasks/${row.id}`);
  assert.ok(row, `unexpected request: ${path}`);
  if(request.method==='DELETE') { removedRows.set(row.id,structuredClone(row)); rows.splice(rows.indexOf(row),1); return {ok:true,json:async()=>({ok:true})}; }
  const response = updateRow(row, JSON.parse(request.body));
  await afterMoveWrite?.();
  return {ok:true,json:async()=>response};
};
try {
  const dashboard=useDashboardData();
  await dashboard.loadDashboard();
  await dashboard.mergeTaskToPrevious(dashboard.newTasks.value[1]);
  assert.deepEqual(dashboard.focusTaskId.value,{taskId:'0',selection:{from:11,to:11}});
  assert.equal(rows[0].title.content[0].content.map(node=>node.text).join(''),'First taskSecond task');
  rows.push({id:'empty',page:'dashboard:new',title:emptyDoc,content:emptyDoc,position:2,updatedAt:1,completedAt:null},
    {id:'next',page:'dashboard:new',title:doc('Next'),content:emptyDoc,position:3,updatedAt:1,completedAt:null});
  await dashboard.loadDashboard();
  await dashboard.deleteTask(dashboard.newTasks.value.find(task=>task.id==='empty'),{direction:'forward'});
  assert.deepEqual(dashboard.focusTaskId.value,{taskId:'next',selection:{from:1,to:1}});


  // Server ordering interleaves categories: Backspace must stay in its column.
  rows.push(
    {id:'notes-first',page:'dashboard:main',title:doc('Notes first'),content:emptyDoc,position:1,updatedAt:1,completedAt:null,recurrence:{type:'notes'}},
    {id:'other-column',page:'dashboard:main',title:doc('Other column'),content:emptyDoc,position:2,updatedAt:1,completedAt:null},
    {id:'notes-second',page:'dashboard:main',title:doc('Notes second'),content:emptyDoc,position:3,updatedAt:1,completedAt:null,recurrence:{type:'notes'}});
  await dashboard.loadDashboard();
  const beforeBoundary=structuredClone(rows);
  assert.equal(await dashboard.mergeTaskToPrevious(dashboard.mainTasks.value.find(task=>task.id==='other-column')),false);
  assert.deepEqual(rows,beforeBoundary,'first task in a column cannot merge into another column');
  await dashboard.mergeTaskToPrevious(dashboard.mainTasks.value.find(task=>task.id==='notes-second'));
  assert.equal(rows.find(task=>task.id==='notes-first').title.content[0].content.map(node=>node.text).join(''),'Notes firstNotes second');
  assert.equal(rows.find(task=>task.id==='other-column').title.content[0].content[0].text,'Other column');
  assert.equal(dashboard.focusTaskId.value.taskId,'notes-first');

  const lines={type:'doc',content:[{type:'bulletList',content:[{type:'listItem',content:[{type:'paragraph',content:[{type:'text',text:'Tail'}]}]}]}]};
  rows.find(task=>task.id==='notes-first').content=structuredClone(lines);
  rows.push({id:'notes-third',page:'dashboard:main',title:doc('Next title'),content:structuredClone(lines),position:4,updatedAt:1,completedAt:null,recurrence:{type:'notes'}});
  await dashboard.loadDashboard();
  await dashboard.mergeTaskWithNext(dashboard.mainTasks.value.find(task=>task.id==='notes-first'));
  assert.deepEqual(dashboard.focusContentTarget.value,{taskId:'notes-first',selection:{from:7,to:7}});
  assert.equal(rows.find(task=>task.id==='notes-first').content.content[0].content[0].content[0].content.map(node=>node.text).join(''),'TailNext title');
  assert.equal(rows.some(task=>task.id==='notes-third'),false);
  await dashboard.undo();
  assert.equal(rows.find(task=>task.id==='notes-third').page,'dashboard:main');
  assert.deepEqual(rows.find(task=>task.id==='notes-first').content,lines);
  await dashboard.redo();
  assert.equal(rows.some(task=>task.id==='notes-third'),false);
  const { currentWeekDays } = await import('../src/utils/categoryUtils.js');
  const sunday = currentWeekDays().at(-1).dateKey;
  const created = await dashboard.createTask('dashboard:main', doc('Sunday task'), emptyDoc, 10, `day-${sunday}`);
  assert.equal(rows.find(row => row.id === created).scheduledDate, sunday);
  const movable = dashboard.newTasks.value[0];
  const original = structuredClone(rows.find(row => row.id === movable.id));
  await dashboard.setTaskCategory(movable, `day-${sunday}`);
  assert.equal(rows.find(row => row.id === movable.id).scheduledDate, sunday);
  assert.equal(rows.find(row => row.id === movable.id).page, 'dashboard:main');
  await dashboard.undo();
  assert.equal(rows.find(row => row.id === movable.id).page, original.page);
  await dashboard.redo();
  assert.equal(rows.find(row => row.id === movable.id).scheduledDate, sunday);
  await assert.rejects(dashboard.setTaskCategory(movable, 'day-2000-01-01'));
  const current = dashboard.mainTasks.value.find(row => row.id === movable.id);
  await dashboard.applyTaskMove(current, 'new', 20);
  assert.equal(rows.find(row => row.id === movable.id).scheduledDate, null);
  await dashboard.undo();
  assert.equal(rows.find(row => row.id === movable.id).scheduledDate, sunday);
  await dashboard.redo();
  assert.equal(rows.find(row => row.id === movable.id).page, 'dashboard:new');
  const newTask = dashboard.newTasks.value.find(row => row.id === movable.id);
  await dashboard.applyTaskMove(newTask, `week-${sunday}`, 21, sunday);
  assert.equal(rows.find(row => row.id === movable.id).page, 'dashboard:main');
  assert.equal(rows.find(row => row.id === movable.id).scheduledDate, sunday);

  const group = [dashboard.newTasks.value.find(task => task.id === 'next'), dashboard.mainTasks.value.find(task => task.id === movable.id)];
  const groupIds = group.map(task => task.id);
  const groupPositions = () => groupIds.map(id => rows.find(row => row.id === id).position);
  const oldPositions = groupPositions();
  await dashboard.setTaskCategory(group, 'no-date');
  assert.deepEqual(batchWrites.at(-1), groupIds, 'Move uses the entire selection in visual order');
  assert.ok(groupIds.every(id => rows.find(row => row.id === id).scheduledDate === 'no-date'));
  assert.ok(groupPositions()[0] < groupPositions()[1]);
  const movedPositions = groupPositions();
  await dashboard.undo();
  assert.deepEqual(groupPositions(), oldPositions);
  assert.deepEqual(batchWrites.at(-1), groupIds, 'Undo writes the group as a batch');
  await dashboard.redo();
  assert.deepEqual(groupPositions(), movedPositions);

  const { formatDateKey, getWeekStart, weekScheduleKey } = await import('../src/utils/dateUtils.js');
  const { relativeWeekStart } = await import('../src/utils/categoryUtils.js');
  for (const offset of [1, 3, -1, 8]) {
    const date = new Date(); date.setDate(date.getDate() + offset);
    const dateKey = formatDateKey(date);
    const category = `week-${formatDateKey(getWeekStart(date))}`;
    const sourceId = await dashboard.createTask('dashboard:main', doc('Source'), emptyDoc, 50 + offset, category);
    const source = rows.find(row => row.id === sourceId);
    source.scheduledDate = dateKey;
    await dashboard.loadDashboard();
    const childId = await dashboard.createTaskBelow(source, category);
    assert.equal(rows.find(row => row.id === childId).scheduledDate, dateKey, 'Enter inherits the source date');
    assert.equal(dashboard.focusTaskId.value, childId);
    await dashboard.undo();
    assert.equal(rows.some(row => row.id === childId), false);
    await dashboard.redo();
    assert.equal(rows.find(row => row.id === childId).scheduledDate, dateKey, 'Redo retains the inherited date');
    const independentId = await dashboard.createTaskBelow(source, category, null, {inheritScheduledDate:false});
    const weekKey = formatDateKey(getWeekStart(date));
    let expectedDefault = weekKey;
    if (weekKey === formatDateKey(getWeekStart(new Date()))) expectedDefault = formatDateKey(new Date());
    if ([1, 2].some(weeks => weekKey === formatDateKey(relativeWeekStart(weeks)))) expectedDefault = weekScheduleKey(weekKey);
    assert.equal(rows.find(row => row.id === independentId).scheduledDate, expectedDefault, 'column tail retains its independent date default');
    await dashboard.splitTitleToNewTask(source, category, { newTitle: doc('Split'), newContent: emptyDoc });
    assert.equal(rows.find(row => row.id === dashboard.focusTaskId.value).scheduledDate, dateKey);
    await dashboard.splitSubcontentToNewTask(source, {categoryId:category,title:doc('Outdent'),content:emptyDoc});
    assert.equal(rows.find(row => row.id === dashboard.focusTaskId.value).scheduledDate, dateKey);
  }

  const tabContent={type:'doc',content:[{type:'bulletList',content:[{type:'listItem',content:[{type:'paragraph'}]},{type:'listItem',content:doc('Keep notes').content},{type:'listItem',content:[{type:'paragraph'}]}]}]};
  rows.push({id:'tab-upper',page:'dashboard:main',title:doc('Tab parent'),content:tabContent,position:100,updatedAt:1,completedAt:null,recurrence:{type:'notes'}},
    {id:'tab-other',page:'dashboard:main',title:doc('Other category'),content:emptyDoc,position:101,updatedAt:1,completedAt:null},
    {id:'tab-source',page:'dashboard:main',title:emptyDoc,content:emptyDoc,position:102,updatedAt:1,completedAt:null,recurrence:{type:'notes'}});
  await dashboard.loadDashboard();
  const otherBefore=structuredClone(rows.find(r=>r.id==='tab-other'));
  assert.equal(await dashboard.moveTaskToPrevious(dashboard.mainTasks.value.find(r=>r.id==='tab-source')),true);
  assert.deepEqual(rows.find(r=>r.id==='tab-other'),otherBefore,'Tab stays in its visible category');
  assert.deepEqual(rows.find(r=>r.id==='tab-upper').content.content[0].content.slice(0,3),tabContent.content[0].content);
  const tabMerged=structuredClone(rows.find(r=>r.id==='tab-upper').content);
  await dashboard.undo();
  assert.deepEqual(rows.find(r=>r.id==='tab-upper').content,tabContent);
  assert.equal(rows.find(r=>r.id==='tab-source').page,'dashboard:main');
  await dashboard.redo();
  assert.deepEqual(rows.find(r=>r.id==='tab-upper').content,tabMerged);

  dashboard.maximizedCategoryId.value='notes';
  assert.equal(await dashboard.navigateToTask('other-column'),true);
  assert.equal(dashboard.maximizedCategoryId.value,null,'opening a source in another column cannot leave it hidden behind maximization');

  // Next week uses chronological weekday order even when server positions
  // interleave, while adjacent insertion uses the source day's neighbours.
  rows.length = 0;
  const nextStart = getWeekStart(new Date()); nextStart.setDate(nextStart.getDate() + 7);
  const nextWeekId = `week-${formatDateKey(nextStart)}`;
  const nextDays = Array.from({length:7}, (_,index)=>{const date=new Date(nextStart);date.setDate(date.getDate()+index);return formatDateKey(date);});
  for (const [id,day,position] of [['wed',2,0],['mon',0,10],['tue',1,20],['wed-tail',2,30]]) {
    rows.push({id,page:'dashboard:main',title:doc(id),content:emptyDoc,position,updatedAt:1,completedAt:null,scheduledDate:nextDays[day],recurrence:null});
  }
  await dashboard.loadDashboard();
  const source = dashboard.mainTasks.value.find(task=>task.id==='tue');
  dashboard.navigateHorizontal(source, 1);
  assert.equal(dashboard.focusTaskId.value.taskId, 'wed', 'Right follows the visible day order');
  dashboard.navigateHorizontal(source, -1);
  assert.equal(dashboard.focusTaskId.value.taskId, 'mon', 'Left follows the visible day order');
  const adjacent = await dashboard.createTaskBelow(dashboard.mainTasks.value.find(task=>task.id==='wed'),nextWeekId);
  assert.equal(rows.find(task=>task.id===adjacent).scheduledDate,nextDays[2]);
  assert.equal(rows.find(task=>task.id===adjacent).position,15,'use Wednesday neighbours, not Monday/Tuesdays interleaved positions');
  for (const date of nextDays) {
    const id = await dashboard.createTask('dashboard:main',doc('Day addition'),emptyDoc,50,`day-${date}`);
    assert.equal(rows.find(task=>task.id===id).scheduledDate,date);
    await dashboard.setTaskCategory(dashboard.mainTasks.value.find(task=>task.id==='tue'), `day-${date}`);
    assert.equal(rows.find(task=>task.id==='tue').scheduledDate,date, 'Next week picker assigns each weekday');
  }

  const twoWeeksDate = formatDateKey(relativeWeekStart(2));
  const unassignedTwoWeeks = weekScheduleKey(twoWeeksDate);
  rows.push({id:'postpone',page:'dashboard:new',title:doc('Later'),content:tabContent,position:100,updatedAt:1,completedAt:null,recurrence:{type:'notes'}});
  await dashboard.loadDashboard();
  dashboard.maximizedCategoryId.value = 'new';
  await dashboard.setTaskCategory(dashboard.newTasks.value.find(task=>task.id==='postpone'), 'two-weeks');
  assert.equal(dashboard.maximizedCategoryId.value, 'new', 'moving out of maximized New tasks keeps it maximized');
  dashboard.maximizedCategoryId.value = null;
  assert.equal(rows.find(task=>task.id==='postpone').scheduledDate, unassignedTwoWeeks);
  assert.equal(rows.find(task=>task.id==='postpone').page, 'dashboard:main');
  assert.equal(rows.find(task=>task.id==='postpone').recurrence, null);
  assert.deepEqual(rows.find(task=>task.id==='postpone').content, tabContent, 'postponing never changes text');
  assert.equal(dashboard.mainCategories.value.find(category=>category.id===`week-${twoWeeksDate}`).label, 'In two weeks');
  await dashboard.undo();
  assert.equal(rows.find(task=>task.id==='postpone').page, 'dashboard:new');
  assert.deepEqual(rows.find(task=>task.id==='postpone').recurrence, {type:'notes'});
  await dashboard.redo();
  assert.equal(rows.find(task=>task.id==='postpone').scheduledDate, unassignedTwoWeeks);
  const postponedAddition = await dashboard.createTask('dashboard:main',doc('Later addition'),emptyDoc,101,'two-weeks');
  assert.equal(rows.find(task=>task.id===postponedAddition).scheduledDate, unassignedTwoWeeks);
  await dashboard.applyTaskMove(dashboard.mainTasks.value.find(task=>task.id==='tue'), `week-${twoWeeksDate}`, 102);
  assert.equal(rows.find(task=>task.id==='tue').scheduledDate, unassignedTwoWeeks, 'column drops use the same week-only value');
  const explicitMonday = await dashboard.createTask('dashboard:main',doc('Monday addition'),emptyDoc,103,`day-${twoWeeksDate}`);
  assert.equal(rows.find(task=>task.id===explicitMonday).scheduledDate, twoWeeksDate);
  await dashboard.setTaskCategory(dashboard.findTaskById('postpone'), 'next-week');
  const unassignedNextWeek = weekScheduleKey(nextDays[0]);
  assert.equal(rows.find(task=>task.id==='postpone').scheduledDate, unassignedNextWeek);
  const below = await dashboard.createTaskBelow(dashboard.findTaskById('postpone'), nextWeekId);
  assert.equal(rows.find(task=>task.id===below).scheduledDate, unassignedNextWeek, 'Enter inherits an unassigned week');

  rows.length = 0;
  const persistentGroupIds = ['group-a', 'group-b', 'group-c'];
  for (const [index, id] of persistentGroupIds.entries()) {
    rows.push({ id, page: 'dashboard:new', title: doc(id), content: emptyDoc,
      position: index, updatedAt: 1, completedAt: null });
  }
  await dashboard.loadDashboard();
  const [first, middle, last] = persistentGroupIds;
  const findGroupRow = id => dashboard.findTaskById(id);
  await dashboard.changeTaskGroup(findGroupRow(middle), new Set(persistentGroupIds), 'create');
  const groupId = findGroupRow(first).groupId;
  assert.ok(groupId);
  await dashboard.setTaskCategory(findGroupRow(middle), 'uncategorized');
  assert.equal(findGroupRow(middle).groupId, null);
  assert.equal(findGroupRow(first).groupId, groupId);
  await dashboard.undo();
  await dashboard.setTaskCategory(persistentGroupIds.map(findGroupRow), 'uncategorized');
  assert.deepEqual(dashboard.taskGroupRows(findGroupRow(first)).map(row => [row.id, row.groupId]),
    persistentGroupIds.map(id => [id, groupId]));
  dashboard.maximizedCategoryId.value = 'uncategorized';
  const movedDay = nextDays[2];
  afterMoveWrite = async () => {
    await dashboard.loadDashboard();
    assert.deepEqual(dashboard.mainCategories.value.find(category => category.id === 'uncategorized')?.tasks, [],
      'a reload after the write but before its response keeps the maximized column available');
  };
  try {
    await dashboard.setTaskCategory(persistentGroupIds.map(findGroupRow), `day-${movedDay}`);
  } finally {
    afterMoveWrite = null;
  }
  assert.equal(dashboard.maximizedCategoryId.value, 'uncategorized');
  assert.deepEqual(dashboard.mainCategories.value.find(category => category.id === 'uncategorized').tasks, []);
  assert.ok(persistentGroupIds.every(id => findGroupRow(id).scheduledDate === movedDay && findGroupRow(id).groupId === groupId));
  await dashboard.undo();
  assert.ok(persistentGroupIds.every(id => findGroupRow(id).scheduledDate === null));
  dashboard.maximizedCategoryId.value = null;
  await dashboard.changeTaskGroup(findGroupRow(middle), new Set([middle]), 'detach');
  assert.equal(findGroupRow(middle).groupId, null);
  assert.ok(findGroupRow(middle).position > findGroupRow(last).position);
  await dashboard.undo();
  assert.equal(findGroupRow(middle).groupId, groupId);
  assert.ok(findGroupRow(middle).position < findGroupRow(last).position);
  await dashboard.redo();
  await dashboard.changeTaskGroup(findGroupRow(middle), new Set(), 'attach-above');
  assert.equal(findGroupRow(middle).groupId, groupId);

  const additions = ['before', 'after-1', 'after-2'];
  for (const [id, position] of [['before', -20], ['gap-before', -10], ['after-1', 10], ['gap-after', 20], ['after-2', 30]]) {
    rows.push({ id, page: 'dashboard:main', title: doc(id), content: emptyDoc, position, updatedAt: 1, completedAt: null });
  }
  await dashboard.loadDashboard();
  const extendedSelection = new Set([...persistentGroupIds, ...additions]);
  await dashboard.changeTaskGroup(findGroupRow('after-2'), extendedSelection, 'extend');
  const order = () => dashboard.taskGroupRows(findGroupRow(first)).map(row => row.id);
  const extendedOrder = ['gap-before', 'before', first, last, middle, 'after-1', 'after-2', 'gap-after'];
  assert.deepEqual(order(), extendedOrder);
  assert.ok(additions.every(id => findGroupRow(id).groupId === groupId));
  assert.equal(findGroupRow('gap-before').position, -10);
  assert.equal(findGroupRow('gap-after').position, 20);
  await dashboard.undo();
  assert.deepEqual(order(), ['before', 'gap-before', first, last, middle, 'after-1', 'gap-after', 'after-2']);
  assert.ok(additions.every(id => !findGroupRow(id).groupId));
  await dashboard.redo();
  assert.deepEqual(order(), extendedOrder);
  assert.ok(additions.every(id => findGroupRow(id).groupId === groupId));

  const selected = () => [first, last].map(findGroupRow);
  rows.find(row => row.id === first).isPrivate = true;
  await dashboard.loadDashboard();
  await dashboard.applyTaskAction(selected(), 'privacy');
  assert.ok(selected().every(row => row.isPrivate));
  assert.ok(selected().every(row => row.groupId === groupId));
  assert.equal(!!findGroupRow(middle).isPrivate, false, 'unselected members retain their privacy');
  await dashboard.undo();
  assert.equal(findGroupRow(first).isPrivate, true);
  assert.equal(findGroupRow(last).isPrivate, false);
  await dashboard.redo();
  await dashboard.applyTaskAction(selected(), 'privacy');
  assert.ok(selected().every(row => !row.isPrivate));
  await dashboard.applyTaskAction(selected(), 'complete');
  const completed = findGroupRow(first).completedAt;
  assert.ok(completed);
  assert.equal(findGroupRow(last).completedAt, completed);
  await dashboard.undo();
  assert.ok(selected().every(row => row.completedAt === null));
  await dashboard.redo();
  assert.equal(findGroupRow(first).completedAt, completed);
  await dashboard.applyTaskAction(selected(), 'delete');
  assert.equal(findGroupRow(first), null);
  assert.equal(findGroupRow(last), null);
  await dashboard.undo();
  assert.equal(findGroupRow(first).completedAt, completed);
  assert.equal(findGroupRow(last).completedAt, completed);
  await dashboard.redo();
  assert.equal(findGroupRow(first), null);
  assert.equal(findGroupRow(last), null);

} finally {
  globalThis.fetch = originalFetch;
  globalThis.document = originalDocument;
  globalThis.requestAnimationFrame = originalFrame;
}
