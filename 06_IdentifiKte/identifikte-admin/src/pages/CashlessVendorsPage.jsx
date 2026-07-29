import { useState, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { Sidebar } from '../components/layout/Sidebar';
import { useToast } from '../context/ToastContext';
import { Plus, Search, Store, Trash2 } from 'lucide-react';
import { useCashlessVendors } from '../hooks/useCashlessVendors';
import PageErrorBanner from '../components/PageErrorBanner';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Loader } from '../components/ui/Loader';
import ConfirmDialog from '../components/staff/ConfirmDialog';
import { Dialog } from '../components/ui/Dialog';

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
    <div className="flex h-screen bg-surface-base overflow-hidden">
      <Sidebar eventId={eventId} className="shrink-0" />

      <main className="flex-1 flex flex-col h-full relative overflow-y-auto w-full">
        <div className="max-w-6xl mx-auto w-full p-4 sm:p-6 lg:p-8">
          
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
            <div>
              <h1 className="text-2xl font-bold text-text-primary tracking-tight">Comercios (Cashless)</h1>
              <p className="text-text-secondary mt-1 max-w-2xl">
                Administra los foodtrucks y tiendas. Crea cuentas para que puedan iniciar sesión en la App Scanner y cobrar.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Button onClick={() => setIsAddOpen(true)} className="w-full sm:w-auto shadow-sm">
                <Plus className="w-4 h-4 mr-2" />
                Nuevo Comercio
              </Button>
            </div>
          </div>

          <PageErrorBanner error={error} />

          <div className="bg-surface-base border border-border-default rounded-xl shadow-sm overflow-hidden mb-8">
            <div className="p-4 border-b border-border-default flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-surface-base">
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-secondary" />
                <Input
                  type="text"
                  placeholder="Buscar comercio por nombre o email..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 h-10 w-full"
                />
              </div>
            </div>

            <div className="overflow-x-auto min-h-[400px]">
              {loading ? (
                <div className="p-12 flex flex-col items-center justify-center text-text-secondary">
                  <Loader className="w-8 h-8 mb-4 text-brand-primary" />
                  <p>Cargando comercios...</p>
                </div>
              ) : filteredVendors.length === 0 ? (
                <div className="p-12 flex flex-col items-center justify-center text-text-secondary">
                  <Store className="w-12 h-12 mb-4 opacity-20" />
                  <p className="text-lg font-medium text-text-primary">No se encontraron comercios</p>
                  <p className="mt-1">
                    {search ? 'Intenta con otros términos de búsqueda.' : 'Comienza agregando un nuevo comercio.'}
                  </p>
                  {!search && (
                    <Button onClick={() => setIsAddOpen(true)} variant="outline" className="mt-4">
                      <Plus className="w-4 h-4 mr-2" />
                      Agregar Comercio
                    </Button>
                  )}
                </div>
              ) : (
                <table className="w-full text-sm text-left">
                  <thead className="bg-surface-elevated text-text-secondary font-medium border-b border-border-default sticky top-0 z-10">
                    <tr>
                      <th className="px-6 py-4 truncate">Nombre del Comercio</th>
                      <th className="px-6 py-4">Usuario (Email)</th>
                      <th className="px-6 py-4 text-right">Ventas Totales</th>
                      <th className="px-6 py-4 text-center">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-default">
                    {filteredVendors.map((vendor) => (
                      <tr key={vendor.id} className="hover:bg-surface-elevated transition-colors bg-surface-base">
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-brand-primary/10 flex items-center justify-center text-brand-primary shrink-0">
                              <Store className="w-4 h-4" />
                            </div>
                            <div className="font-medium text-text-primary truncate max-w-[200px]">
                              {vendor.name}
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="text-text-secondary font-mono text-xs">{vendor.email}</div>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <span className="font-semibold text-brand-primary text-base">
                            ${Number(vendor.total_sales_amount || 0).toLocaleString('es-AR')}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-center">
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            onClick={() => setDeleteTarget(vendor)}
                            className="text-error hover:bg-error/10 hover:text-error"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      </main>

      <Dialog isOpen={isAddOpen} onClose={() => setIsAddOpen(false)} title="Agregar Comercio">
        <form onSubmit={handleCreate} className="space-y-4 pt-4">
          <div>
            <label className="block text-sm font-medium text-text-primary mb-1">Nombre del Comercio</label>
            <Input
              value={newVendorName}
              onChange={(e) => setNewVendorName(e.target.value)}
              placeholder="Ej: Hamburguesas Carlitos"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-text-primary mb-1">Email de Acceso (App Scanner)</label>
            <Input
              type="email"
              value={newVendorEmail}
              onChange={(e) => setNewVendorEmail(e.target.value)}
              placeholder="carlitos@gmail.com"
              required
            />
            <p className="text-xs text-text-secondary mt-1">Con este email iniciarán sesión en la App Scanner.</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-text-primary mb-1">Contraseña temporal</label>
            <Input
              type="password"
              value={newVendorPassword}
              onChange={(e) => setNewVendorPassword(e.target.value)}
              placeholder="Minimo 6 caracteres"
              required
              minLength={6}
            />
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t border-border-default">
            <Button variant="outline" type="button" onClick={() => setIsAddOpen(false)}>Cancelar</Button>
            <Button type="submit" loading={isCreating}>Crear Comercio</Button>
          </div>
        </form>
      </Dialog>

      {!!deleteTarget && (
        <ConfirmDialog
          onClose={() => setDeleteTarget(null)}
          onConfirm={handleDelete}
          title="Eliminar Comercio"
          message={`¿Estás seguro que deseas eliminar permanentemente a "${deleteTarget?.name}"? Ya no podrá cobrar en el evento.`}
          confirmLabel="Eliminar"
          confirmVariant="danger"
          loading={isDeleting}
        />
      )}
    </div>
  );
}
