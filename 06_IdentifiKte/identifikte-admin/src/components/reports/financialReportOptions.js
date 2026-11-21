const reportTabs = [
  { id: 'summary', label: 'Resumen' },
  { id: 'sales', label: 'Finanzas' },
  { id: 'checkin', label: 'Asistencia' },
  { id: 'operations', label: 'Operación' },
  { id: 'post-event', label: 'Informe final' },
];
const organizationReportTabs = reportTabs.filter((tab) => tab.id !== 'operations');
export { reportTabs, organizationReportTabs };
