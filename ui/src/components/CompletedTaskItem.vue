<template>
  <TaskItem
    :task="task"
    edit-within-task
    :on-save="save"
    :on-complete="reopen"
    :on-dirty="noop"
    :on-create-below="noop"
    :on-tab-to-previous="noop"
    :on-split-to-new-task="noop"
    :on-focus-prev-task-from-title="noop"
    :on-focus-next-task-from-content="noop"
    :allow-delete="!!onDelete"
    :on-delete="onDelete || noop"
  />
</template>

<script setup>
import TaskItem from "./TaskItem.vue";
import { updateTask } from "../api/tasks.js";
import { normalizeContent, normalizeTitle } from "../utils/taskUtils.js";

const props = defineProps({
  task: { type: Object, required: true },
  onDelete: { type: Function, default: null },
  onReopened: { type: Function, required: true }
});

const noop = () => {};
const save = ({ id, baseUpdatedAt, title, content, isPrivate }) => updateTask(id, {
  baseUpdatedAt, title: normalizeTitle(title), content: normalizeContent(content), isPrivate
});

const reopen = async (task) => {
  if (!task.completedAt) return;
  await updateTask(task.id, { baseUpdatedAt: task.updatedAt, completedAt: null });
  await props.onReopened();
};
</script>
