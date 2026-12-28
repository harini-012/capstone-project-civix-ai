export const workflowLabels = {
  intake: 'Jurisdiction check',
  accepted: 'Ready for assignment',
  field: 'Field investigation',
  inspected: 'Corrective action',
  atr: 'ATR awaiting nodal review',
  verification: 'Grievance verification',
  reroute: 'Returned for rerouting',
};

export function departmentStage(task) {
  return task.workflow?.stage ?? (
    (task.status === 'Awaiting verification' && !task.evidence?.demo) || task.status === 'Verified' ? 'verification' : 'intake'
  );
}