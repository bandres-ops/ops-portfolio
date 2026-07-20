import React, { useState, useEffect, useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../context/ToastContext';
import api from '../../services/api';
import { useOrgBillingData } from '../../hooks/useOrgBillingData';
import { getErrorMessage } from '../../utils/errorHandler';
import { CreditCard, CheckCircle, Package, Link , Receipt} from 'lucide-react';
import React, { useState, useEffect, useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../context/ToastContext';
import api from '../../services/api';
import { useOrgBillingData } from '../../hooks/useOrgBillingData';
import { getErrorMessage } from '../../utils/errorHandler';
import { CreditCard, CheckCircle, Package, Link , Receipt} from 'lucide-react';
import PageErrorBanner from '../../components/PageErrorBanner';
import { Skeleton } from '../../components/ui/Skeleton';
import { EmptyState } from '../../components/ui/EmptyState';
        <h2 className="text-lg font-black uppercase mb-6 flex items-center gap-2 border-b border-border-subtle pb-4">
          <CreditCard className="text-brand-primary" /> Historial de Facturación
        </h2>

        {invoices.length === 0 ? (
          <p className="text-sm text-text-tertiary">No hay facturas aún.</p>
        ) : (
          <div 
            ref={parentRef}
            className="overflow-auto max-h-[400px]"
          >
            <table className="w-full text-left text-sm">
              <thead className="bg-surface-base text-xs uppercase text-text-tertiary border-b border-border-default sticky top-0 z-10">
                <tr>
                  <th className="px-4 py-3">Fecha</th>
                  <th className="px-4 py-3">Monto</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3">Referencia</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {rowVirtualizer.getVirtualItems().length > 0 && (
                  <tr style={{ height: `${rowVirtualizer.getVirtualItems()[0].start}px` }} />
                )}
                {rowVirtualizer.getVirtualItems().map(virtualRow => {
                  const inv = invoices[virtualRow.index];
                  return (
                    <tr 
                      key={inv.id} 
                      ref={rowVirtualizer.measureElement}
                      data-index={virtualRow.index}
                      className="hover:bg-surface-elevated"
                    >
                      <td className="px-4 py-3">{new Date(inv.created_at).toLocaleDateString()}</td>
                      <td className="px-4 py-3 font-bold">${inv.amount}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-1 rounded text-[10px] font-bold uppercase ${inv.status === 'paid' ? 'bg-semantic-success/20 text-semantic-success' : 'bg-semantic-warning/20 text-semantic-warning'}`}>
                          {inv.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{inv.id.substring(0,8)}</td>
                    </tr>
                  );
                })}
                {rowVirtualizer.getVirtualItems().length > 0 && (
                  <tr style={{ height: `${rowVirtualizer.getTotalSize() - rowVirtualizer.getVirtualItems()[rowVirtualizer.getVirtualItems().length - 1].end}px` }} />
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}




