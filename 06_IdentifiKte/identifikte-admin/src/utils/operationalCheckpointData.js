export const addAttendanceSummary = (checkpointList, controls) =>
  checkpointList.map((checkpoint) => {
    const control = controls.find((item) => String(item.id) === String(checkpoint.attendanceControlId));
    return {
      ...checkpoint,
      attendanceSummary: control
        ? {
            expected: Number(control.expected || 0),
            present: Number(control.present || 0),
            pending: Number(control.pending || 0),
            status: control.status,
          }
        : null,
    };
  });
