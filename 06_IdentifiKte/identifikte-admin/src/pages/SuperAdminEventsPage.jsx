import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Sidebar } from '../components/layout/Sidebar';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Loader } from '../components/ui/Loader';
import { useVirtualizer } from '@tanstack/react-virtual';
import api from '../services/api';
import { useToast } from '../context/ToastContext';
import { Calendar, Users, DollarSign, Building } from 'lucide-react';
import PageErrorBanner from '../components/PageErrorBanner';
import { EmptyState } from '../components/ui/EmptyState';
import { TableSkeleton } from '../components/ui/Skeleton';

export default function SuperAdminEventsPage() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const toast = useToast();
  const parentRef = useRef(null);

  const rowVirtualizer = useVirtualizer({
    count: events.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 64,
    overscan: 5,
  });

  const loadEvents = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.get('/api/superadmin/events');
      setEvents(res.data.data?.events || []);
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.error?.message || err.response?.data?.message || 'Error al cargar eventos');
      toast.error('Error al cargar eventos');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEvents();
  }, []);

  const formatMoney = (n, currency = 'ARS') => {
    const locales = { ARS: 'es-AR', MXN: 'es-MX', COP: 'es-CO', CLP: 'es-CL', USD: 'en-US', EUR: 'es-ES' };
    return new Intl.NumberFormat(locales[currency] || 'es-AR', { style: 'currency', currency }).format(n || 0);
  };

  const totalRegistrations = useMemo(() => {
    return events.reduce((acc, ev) => acc + parseInt(ev.stats?.totalRegistrations || 0, 10), 0);
  }, [events]);

  const totalRevenue = useMemo(() => {
    return events.reduce((acc, ev) => acc + parseFloat(ev.stats?.revenue || 0), 0);
  }, [events]);

  return (
    <div className="flex h-screen bg-surface-base relative page-transition-enter overflow-hidden">
      <div className="absolute top-0 left-0 right-0 h-[240px] bg-brand-petrol pointer-events-none z-0 border-b border-border-default" />
      <Sidebar />
      <main className="flex-1 min-w-0 p-4 md:p-8 overflow-y-auto relative z-10 custom-scrollbar">
        <div className="max-w-7xl mx-auto space-y-8">
          {error && <PageErrorBanner title="Error" message={error} onRetry={loadEvents} />}

          <div>
            <h1 className="text-3xl font-black tracking-tight text-text-primary">Todos los Eventos</h1>
            <p className="text-text-secondary mt-1.5 font-medium">Listado global de eventos en todos los tenants</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card className="p-6">
              <div className="flex justify-between items-start">
                <div>
                  <p className="text-xs font-bold text-text-tertiary mb-1 uppercase tracking-wider">Total Eventos</p>
                  <p className="text-2xl font-black text-text-primary">{events.length}</p>
                </div>
                <div className="p-3 bg-brand-primary/10 text-brand-primary rounded-xl"><Calendar className="w-6 h-6" /></div>
              </div>
            </Card>
            <Card className="p-6">
              <div className="flex justify-between items-start">
                <div>
                  <p className="text-xs font-bold text-text-tertiary mb-1 uppercase tracking-wider">Registros Totales</p>
                  <p className="text-2xl font-black text-text-primary">
                    {totalRegistrations}
                  </p>
                </div>
                <div className="p-3 bg-semantic-info/10 text-semantic-info rounded-xl"><Users className="w-6 h-6" /></div>
              </div>
            </Card>
            <Card className="p-6">
              <div className="flex justify-between items-start">
                <div>
                  <p className="text-xs font-bold text-text-tertiary mb-1 uppercase tracking-wider">Ingresos Globales</p>
                  <p className="text-2xl font-black text-text-primary">
                    {formatMoney(totalRevenue)}
                  </p>
                </div>
                <div className="p-3 bg-semantic-success/10 text-semantic-success rounded-xl"><DollarSign className="w-6 h-6" /></div>
              </div>
            </Card>
          </div>

          <Card>
            <div className="p-4 border-b border-border-subtle">
              <h2 className="text-lg font-bold">Listado de Eventos</h2>
            </div>
            <div className="relative">
              {loading ? (
                <div className="p-6"><TableSkeleton rows={4} columns={5} /></div>
              ) : events.length === 0 ? (
                <div className="p-6"><EmptyState icon={Calendar} title="Sin eventos" message="No hay eventos creados en la plataforma." /></div>
              ) : (
                <div ref={parentRef} className="overflow-auto max-h-[600px]">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-surface-elevated/90 backdrop-blur-md text-xs uppercase text-text-tertiary sticky top-0 z-10">
                      <tr>
                        <th className="px-6 py-3">Nombre</th>
                        <th className="px-6 py-3">Organización (Tenant)</th>
                        <th className="px-6 py-3">Fecha Inicio</th>
                        <th className="px-6 py-3">Registros</th>
                        <th className="px-6 py-3 text-right">Recaudación</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle">
                      {rowVirtualizer.getVirtualItems().length > 0 && (
                        <tr style={{ height: `${rowVirtualizer.getVirtualItems()[0].start}px` }} />
                      )}
                      {rowVirtualizer.getVirtualItems().map(virtualRow => {
                        const event = events[virtualRow.index];
                        if (!event) return null;
                        return (
                          <tr
                            key={event.id || `virtual-${virtualRow.index}`}
                            ref={rowVirtualizer.measureElement}
                            data-index={virtualRow.index}
                            className="hover:bg-surface-elevated transition-colors"
                          >
                            <td className="px-6 py-4 font-bold">{String(event?.name || 'Evento sin nombre')}</td>
                            <td className="px-6 py-4">
                              <Badge variant="info" className="flex w-fit items-center gap-1.5 px-2.5 py-1">
                                <Building className="w-3.5 h-3.5" />
                                {String(event?.organization?.name || 'Desconocido')}
                              </Badge>
                            </td>
                            <td className="px-6 py-4 text-sm text-text-secondary">
                              {event?.dates?.startDate ? String(new Date(event.dates.startDate).toLocaleDateString()) : '-'}
                            </td>
                            <td className="px-6 py-4">
                              <span className="font-bold">{String(event?.stats?.totalRegistrations || 0)}</span>
                              <span className="text-text-tertiary text-xs ml-1">total</span>
                            </td>
                            <td className="px-6 py-4 text-right font-medium text-semantic-success">
                              {String(formatMoney(event?.stats?.revenue || 0))}
                            </td>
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
            </div>
          </Card>
        </div>
      </main>
    </div>
  );
}

