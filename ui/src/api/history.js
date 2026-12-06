import { apiGet } from "./client.js";

export const fetchHistory = ({ cursor, taskId } = {}) => {
  const query = new URLSearchParams();
  if (cursor) {
    query.set("before", cursor.completedAt);
    query.set("beforeId", cursor.taskId);
  } else if (taskId) {
    query.set("taskId", taskId);
  }
  return apiGet(query.size ? `/api/history?${query}` : "/api/history");
};
