import { Download } from 'lucide-react';
import { Button } from '../ui/Button';

export default function FinancialExportButton({ handleExport, exporting }) {
  return (
    <Button
      variant="outline"
      leftIcon={<Download size={18} aria-hidden="true" />}
      onClick={handleExport}
      disabled={Boolean(exporting)}
    >
      {exporting ? 'Exportando…' : 'Exportar reporte'}
    </Button>
  );
}
