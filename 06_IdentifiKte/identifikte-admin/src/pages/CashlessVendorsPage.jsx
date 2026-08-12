import { useState, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { Sidebar } from '../components/layout/Sidebar';
import { useToast } from '../context/ToastContext';
import { Plus, Search, Store, Trash2 } from 'lucide-react';
import { useCashlessVendors } from '../hooks/useCashlessVendors';
import PageErrorBanner from '../components/PageErrorBanner';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { PageLoader } from '../components/ui/PageLoader';
import { EmptyState } from '../components/ui/EmptyState';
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
    <div className="flex h-screen bg-surface-base relative page-transition-enter overflow-hidden">
      {/* Brand petrol top banner */}
      <div className="absolute top-0 left-0 right-0 h-[240px] bg-brand-petrol pointer-events-none z-0 border-b border-border-default" />
      <Sidebar eventId={eventId} />
      <main className="flex-1 min-w-0 p-5 md:p-8 overflow-y-auto relative z-10 custom-scrollbar">
        
        {/* Header */}
        <PageHeader
          title="Comercios (Cashless)"
          subtitle="Administra los foodtrucks y tiendas. Crea cuentas para que puedan iniciar sesión en la App Scanner y cobrar."
          actions={
            <Button variant="primary" onClick={() => setIsAddOpen(true)} leftIcon={<Plus size={16} />}>
              Nuevo Comercio
            </Button>
          }
        />

        <PageErrorBanner error={error} className="mb-8" />

        {/* Toolbar & Table */}
        <div className="bg-surface-overlay border border-border-default rounded-xl overflow-hidden mb-8">
          
          <div className="p-4 border-b border-border-subtle bg-surface-elevated">
            <div className="w-full md:w-80">
              <Input
                type="text"
                placeholder="Buscar por nombre o email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                leftIcon={<Search size={16} />}
              />
            </div>
          </div>

          <div className="bg-surface-base min-h-[400px]">
            {loading ? (
              <div className="p-6">
                <TableSkeleton rows={5} columns={4} />
              </div>
            ) : filteredVendors.length === 0 ? (
              <EmptyState 
                icon={Store} 
                title="No hay comercios" 
                message={search ? 'No hay resultados que coincidan con la búsqueda.' : 'Crea el primer comercio para empezar a cobrar en el evento.'} 
              />
            ) : (
              <div className="overflow-x-auto w-full custom-scrollbar" style={{ maxHeight: 'calc(100vh - 350px)' }}>
                <table className="w-full text-sm text-left border-collapse">
                  <thead className="sticky top-0 bg-surface-overlay shadow-sm z-10">
                    <tr>
                      <th className="px-5 py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider border-b border-border-default whitespace-nowrap">Comercio</th>
                      <th className="px-5 py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider border-b border-border-default whitespace-nowrap hidden sm:table-cell">Usuario (Email)</th>
                      <th className="px-5 py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider border-b border-border-default whitespace-nowrap text-right">Ventas Totales</th>
                      <th className="px-5 py-3 text-xs font-semibold text-text-secondary uppercase tracking-wider border-b border-border-default whitespace-nowrap text-right">Acciones</th>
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
                              <div className="text-xs text-text-tertiary sm:hidden font-mono">{vendor.email}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-4 hidden sm:table-cell">
                          <div className="text-xs text-text-secondary font-mono bg-surface-input px-2 py-1 rounded-md inline-block">
                            {vendor.email}
                          </div>
                        </td>
                        <td className="px-5 py-4 text-right">
                          <span className="font-bold text-semantic-success text-base">
                            ${Number(vendor.total_sales_amount || 0).toLocaleString('es-AR')}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-right">
                          <div className="flex justify-end opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                            <Button 
                              variant="ghost" 
                              size="compact" 
                              onClick={() => setDeleteTarget(vendor)}
                              className="text-semantic-error hover:bg-semantic-error/10 hover:border-semantic-error/20"
                            >
                              Eliminar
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
            <div className="px-5 py-3 border-t border-border-default bg-surface-elevated">
              <span className="text-xs text-text-secondary">
                Mostrando <span className="font-semibold text-text-primary">{filteredVendors.length}</span> comercios
              </span>
            </div>
          )}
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
            <p className="text-[11px] text-text-tertiary">Con este email iniciarán sesión en la App Scanner.</p>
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
