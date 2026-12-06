export const formatDateKey = (date) => {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export const getDayKey = () => formatDateKey(new Date());

export const getWeekStart = (date) => {
  const day = date.getDay();
  const diff = (day + 6) % 7;
  const start = new Date(date);
  start.setDate(date.getDate() - diff);
  start.setHours(0, 0, 0, 0);
  return start;
};

export const parseDateKey = (dateKey) => {
  const date = new Date(`${dateKey}T00:00:00`);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date;
};

export const weekScheduleKey = (weekStartKey) => `week:${weekStartKey}`;

export const parseWeekSchedule = (schedule) => {
  const key = /^week:(\d{4}-\d{2}-\d{2})$/.exec(schedule)?.[1];
  const date = key && parseDateKey(key);
  return date?.getDay() === 1 && formatDateKey(date) === key ? date : null;
};

export const scheduledDateLabel = (schedule) => {
  const week = parseWeekSchedule(schedule);
  return week ? `Unassigned · week of ${formatDateKey(week)}` : schedule;
};

export const weekdayLabels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const weekdayNames = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export const toWeekdayNumber = (date) => {
  const day = date.getDay();
  return ((day + 6) % 7) + 1;
};
