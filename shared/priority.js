export const priorities = ['High', 'Medium', 'Low'];

export function normalizePriority(value) {
  return priorities.includes(value) ? value : 'Medium';
}