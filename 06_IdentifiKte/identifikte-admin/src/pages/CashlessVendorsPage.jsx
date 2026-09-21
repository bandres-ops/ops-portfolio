import { useState, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { Sidebar } from '../components/layout/Sidebar';
import { useToast } from '../context/ToastContext';
import { CircleDollarSign, MoreHorizontal, Plus, Search, Store, UsersRound } from 'lucide-react';
import { useCashlessVendors } from '../hooks/useCashlessVendors';
import PageErrorBanner from '../components/PageErrorBanner';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { TableSkeleton } from '../components/ui/Skeleton';
import ConfirmDialog from '../components/staff/ConfirmDialog';
import { Dialog } from '../components/ui/Dialog';
import { PageHeader } from '../components/ui/PageHeader';

export default function CashlessVendorsPage() {
  const { eventId } = useParams();
  const toast = useToast();

  const {
    vendors,
    loading,
    error,
    createVendor,
    deleteVendor,
  } = useCashlessVendors(eventId);

  const [search, setSearch] = useState('');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  
  // Add Vendor Form State
  const [newVendorName, setNewVendorName] = useState('');
  const [newVendorEmail, setNewVendorEmail] = useState('');
  const [newVendorPassword, setNewVendorPassword] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  const filteredVendors = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return vendors;
    return vendors.filter(
      (v) =>
        v.name.toLowerCase().includes(term) ||
        v.email.toLowerCase().includes(term)
    );
  }, [vendors, search]);
  const totalSales = useMemo(() => vendors.reduce((total, vendor) => total + Number(vendor.total_sales_amount || 0), 0), [vendors]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      await deleteVendor(deleteTarget.id);
      toast.success(`El comercio "${deleteTarget.name}" fue eliminado.`);
      setDeleteTarget(null);
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Error al eliminar el comercio.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newVendorName || !newVendorEmail || !newVendorPassword) {
      toast.error('Todos los campos son obligatorios');
      return;
    }
    setIsCreating(true);
    try {
      await createVendor({
        name: newVendorName,
        email: newVendorEmail,
        password: newVendorPassword
      });
      toast.success('Comercio creado exitosamente');
      setIsAddOpen(false);
      setNewVendorName('');
      setNewVendorEmail('');
      setNewVendorPassword('');
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Error al crear el comercio');
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="flex h-screen bg-background relative page-transition-enter overflow-hidden">
      <Sidebar eventId={eventId} />
      <main className="flex-1 min-w-0 p-5 md:p-8 overflow-y-auto relative z-10 custom-scrollbar">
        
        {/* Header */}
        <PageHeader
          title="Comercios y cobros cashless"
          subtitle="Administrá los puntos de venta del evento y sus accesos."
          actions={
            <Button variant="primary" onClick={() => setIsAddOpen(true)} leftIcon={<Plus size={16} />}>
              Nuevo Comercio
            </Button>
          }
        />

        <PageErrorBanner error={error} className="mb-6" />

        {!loading && !error && (
          <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-text-secondary">
            <span><strong className="font-semibold text-text-primary">{vendors.length}</strong> {vendors.length === 1 ? 'comercio registrado' : 'comercios registrados'}</span>
            <span className="hidden text-border-strong sm:inline" aria-hidden="true">•</span>
            <span><strong className="font-semibold text-text-primary">{vendors.length}</strong> {vendors.length === 1 ? 'cuenta de cobro' : 'cuentas de cobro'}</span>
            <span className="hidden text-border-strong sm:inline" aria-hidden="true">•</span>
            <span>Cashless habilitado para este evento</span>
          </div>
        )}

        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_264px]">
          <section className="bg-surface border border-border rounded-xl overflow-hidden">
          
          <div className="p-4 border-b border-border-subtle bg-surface-elevated">
            <div className="w-full max-w-xl">
              <Input
                type="text"
                placeholder="Buscar por nombre o email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                leftIcon={<Search size={16} />}
              />
            </div>
          </div>

          <div className="bg-background min-h-[440px]">
            {loading ? (
              <div className="p-6">
                <TableSkeleton rows={5} columns={4} />
              </div>
            ) : filteredVendors.length === 0 ? (
              <div className="flex min-h-[440px] flex-col items-center justify-center px-6 text-center">
                <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-xl bg-input-background text-text-muted"><Store size={27} strokeWidth={1.5} /></div>
                <h2 className="text-lg font-bold text-text-primary">{search ? 'No encontramos comercios' : 'Todavía no hay comercios'}</h2>
                <p className="mt-2 max-w-sm text-sm leading-6 text-text-secondary">{search ? 'Probá con otro nombre o responsable.' : 'Creá el primer punto de venta para habilitar sus cobros desde Scanner.'}</p>
                {!search && <Button variant="primary" className="mt-6" onClick={() => setIsAddOpen(true)} leftIcon={<Plus size={16} />}>Crear comercio</Button>}
              </div>
            ) : (
              <div className="overflow-x-auto w-full custom-scrollbar" style={{ maxHeight: 'calc(100vh - 350px)' }}>
                <table className="w-full text-sm text-left border-collapse">
                  <thead className="sticky top-0 bg-surface shadow-sm z-10">
                    <tr>
                      <th className="px-5 py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider border-b border-border whitespace-nowrap">Comercio</th>
                      <th className="px-5 py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider border-b border-border whitespace-nowrap hidden md:table-cell">Cuenta de acceso</th>
                      <th className="px-5 py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider border-b border-border whitespace-nowrap text-right">Cobros acumulados</th>
                      <th className="px-5 py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider border-b border-border whitespace-nowrap hidden lg:table-cell">Estado</th>
                      <th className="px-5 py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider border-b border-border whitespace-nowrap text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {filteredVendors.map((vendor) => (
                      <tr key={vendor.id} className="group hover:bg-surface-hover transition-colors duration-150">
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-brand-primary/10 text-brand-primary flex items-center justify-center shrink-0">
                              <Store size={18} />
                            </div>
                            <div>
                              <div className="font-semibold text-text-primary mb-0.5">{vendor.name}</div>
                              <div className="text-xs text-text-muted md:hidden">{vendor.email}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-4 hidden md:table-cell">
                          <div className="text-sm text-text-secondary">{vendor.email}</div>
                        </td>
                        <td className="px-5 py-4 text-right font-semibold text-success">
                          <span className="font-bold text-success text-base">
                            ${Number(vendor.total_sales_amount || 0).toLocaleString('es-AR')}
                          </span>
                        </td>
                        <td className="hidden px-5 py-4 lg:table-cell"><span className="inline-flex items-center gap-2 rounded-full border border-brand-primary/25 bg-brand-primary/10 px-2.5 py-1 text-xs font-semibold text-brand-primary"><span className="h-2 w-2 rounded-full bg-brand-primary" />Activo</span></td>
                        <td className="px-5 py-4 text-right">
                          <div className="flex justify-end">
                            <Button 
                              variant="ghost" 
                              size="compact" 
                              onClick={() => setDeleteTarget(vendor)}
                              className="text-text-secondary hover:bg-semantic-error/10 hover:text-danger"
                              aria-label={`Eliminar ${vendor.name}`}
                            >
                              <MoreHorizontal size={19} aria-hidden="true" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          
          {!loading && filteredVendors.length > 0 && (
            <div className="flex items-center justify-between gap-4 px-5 py-3 border-t border-border bg-surface-elevated">
              <span className="text-xs text-text-secondary">
                Mostrando <span className="font-semibold text-text-primary">{filteredVendors.length}</span> de {vendors.length} comercios
              </span>
              <span className="text-xs font-semibold text-text-primary">${totalSales.toLocaleString('es-AR')} cobrados</span>
            </div>
          )}
          </section>

          <aside className="rounded-xl border border-border bg-surface p-6">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-input-background text-text-primary"><CircleDollarSign size={24} /></div>
            <h2 className="mt-6 text-xl font-bold text-text-primary">Accesos de cobro</h2>
            <p className="mt-2 text-sm leading-6 text-text-secondary">Los comercios inician sesión desde Scanner con la cuenta que creás para cada punto de venta.</p>
            <div className="my-6 border-t border-border-subtle" />
            <div className="flex items-center gap-3 text-sm text-text-secondary"><UsersRound size={18} className="text-brand-primary" /><span>Cada cuenta cobra sólo para su comercio.</span></div>
          </aside>
        </div>
      </main>

      <Dialog isOpen={isAddOpen} onClose={() => setIsAddOpen(false)} title="Agregar Comercio">
        <form onSubmit={handleCreate} className="space-y-5 pt-4">
          <div className="space-y-2">
            <label className="text-xs font-semibold text-text-secondary uppercase tracking-wider">Nombre del Comercio</label>
            <Input
              value={newVendorName}
              onChange={(e) => setNewVendorName(e.target.value)}
              placeholder="Ej: Hamburguesas Carlitos"
              required
            />
          </div>
          <div className="space-y-2">
            <label className="text-xs font-semibold text-text-secondary uppercase tracking-wider">Email de Acceso (App Scanner)</label>
            <Input
              type="email"
              value={newVendorEmail}
              onChange={(e) => setNewVendorEmail(e.target.value)}
              placeholder="carlitos@gmail.com"
              required
            />
            <p className="text-[11px] text-text-muted">Con este email iniciarán sesión en la App Scanner.</p>
          </div>
          <div className="space-y-2">
            <label className="text-xs font-semibold text-text-secondary uppercase tracking-wider">Contraseña temporal</label>
            <Input
              type="password"
              value={newVendorPassword}
              onChange={(e) => setNewVendorPassword(e.target.value)}
              placeholder="Mínimo 6 caracteres"
              required
              minLength={6}
            />
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t border-border-subtle mt-6">
            <Button variant="outline" type="button" onClick={() => setIsAddOpen(false)}>Cancelar</Button>
            <Button variant="primary" type="submit" isLoading={isCreating}>Crear Comercio</Button>
          </div>
        </form>
      </Dialog>

      {!!deleteTarget && (
        <ConfirmDialog
          onClose={() => setDeleteTarget(null)}
          onConfirm={handleDelete}
          title="Eliminar Comercio"
          message={`¿Estás seguro que deseas eliminar permanentemente a "${deleteTarget?.name}"? Ya no podrá cobrar en el evento.`}
          confirmLabel="Sí, eliminar"
          confirmVariant="primary"
          loading={isDeleting}
        />
      )}
    </div>
  );
}
