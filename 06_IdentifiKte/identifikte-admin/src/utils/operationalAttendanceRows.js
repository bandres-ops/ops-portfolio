export function getOperationalAttendanceRows(attendanceResult) {
  return attendanceResult?.status === 'fulfilled' ? attendanceResult.value.data?.data?.items || [] : [];
}
