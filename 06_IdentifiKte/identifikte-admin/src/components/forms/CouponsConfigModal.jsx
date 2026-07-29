import React, { useState, useEffect } from 'react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { X, Trash2, Plus, Loader2, Tag, Calendar, Percent, DollarSign } from 'lucide-react';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { parse, isValid } from 'date-fns';

export default function CouponsConfigModal({ eventId, onClose }) {
  const toast = useToast();
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  
  const [newCoupon, setNewCoupon] = useState({
    code: '',
    discount_type: 'percentage',
    discount_value: '',
    usage_limit: '',
    valid_from: '',
    valid_until: ''
  });

  const fetchCoupons = async () => {
    setLoading(true);
    try {
      const { data } = await api.get(`/api/admin/events/${eventId}/coupons`);
      setCoupons(data.data || []);
    } catch (err) {
      toast.error('Error al cargar los cupones');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCoupons();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newCoupon.code || !newCoupon.discount_value) {
      toast.error('Código y valor son requeridos');
      return;
    }
    
    setCreating(true);
    try {
      let parsedFrom = null;
      let parsedUntil = null;
      
      const parseCustomDate = (dateString) => {
        if (!dateString) return null;
        const parsed = parse(dateString, 'dd/MM/yyyy HH:mm', new Date());
        if (!isValid(parsed)) throw new Error(`Formato de fecha inválido. Usa el formato DD/MM/YYYY HH:MM (Ej: 30/12/2026 14:30)`);
        return parsed.toISOString();
      };
      
      try {
        parsedFrom = parseCustomDate(newCoupon.valid_from);
        parsedUntil = parseCustomDate(newCoupon.valid_until);
      } catch (err) {
        toast.error(err.message);
        setCreating(false);
        return;
      }

      const payload = {
        ...newCoupon,
        code: newCoupon.code.toUpperCase(),
        discount_value: Number(newCoupon.discount_value),
        usage_limit: newCoupon.usage_limit ? Number(newCoupon.usage_limit) : null,
        valid_from: parsedFrom,
        valid_until: parsedUntil,
      };

      await api.post(`/api/admin/events/${eventId}/coupons`, payload);
      toast.success('Cupón creado exitosamente');
      setNewCoupon({
        code: '',
        discount_type: 'percentage',
        discount_value: '',
        usage_limit: '',
        valid_from: '',
        valid_until: ''
      });
      fetchCoupons();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Error al crear cupón');
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (couponId) => {
    if (!window.confirm('¿Seguro que deseas eliminar este cupón?')) return;
    try {
      await api.delete(`/api/admin/events/${eventId}/coupons/${couponId}`);
      toast.success('Cupón eliminado');
      fetchCoupons();
    } catch (err) {
      toast.error('Error al eliminar cupón');
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-brand-primary/50 backdrop-blur-sm flex items-center justify-center p-4">
      <Card className="w-full max-w-4xl max-h-[90vh] overflow-y-auto bg-surface-elevated p-6 sm:p-8 shadow-2xl flex flex-col">
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <span className="block text-xs font-bold uppercase tracking-widest text-brand-primary mb-1">Ventas & Marketing</span>
            <h3 className="text-xl font-bold text-text-primary">Cupones de Descuento (Early Bird)</h3>
          </div>
          <button 
            type="button" 
            className="p-2 -mr-2 -mt-2 text-text-tertiary hover:text-text-primary rounded-lg hover:bg-surface-overlay transition-colors"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </div>
        
        <div className="flex flex-col gap-6 flex-1">
          {/* Form to add new coupon */}
          <form onSubmit={handleCreate} className="bg-surface-base p-5 rounded-xl border border-border-default flex flex-col gap-4">
            <h4 className="font-bold text-text-primary flex items-center gap-2">
              <Plus size={18} /> Crear Nuevo Cupón
            </h4>
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold text-text-secondary uppercase">Código</label>
                <div className="relative">
                  <Tag size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary" />
                  <input
                    type="text"
                    required
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-border-default bg-surface-white text-text-primary focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary uppercase"
                    placeholder="Ej: PREVENTA1"
                    value={newCoupon.code}
                    onChange={(e) => setNewCoupon({ ...newCoupon, code: e.target.value.toUpperCase() })}
                  />
                </div>
              </div>
              
              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold text-text-secondary uppercase">Tipo de Descuento</label>
                <select
                  className="w-full px-3 py-2 rounded-lg border border-border-default bg-surface-white text-text-primary focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary"
                  value={newCoupon.discount_type}
                  onChange={(e) => setNewCoupon({ ...newCoupon, discount_type: e.target.value })}
                >
                  <option value="percentage">Porcentaje (%)</option>
                  <option value="fixed">Monto Fijo ($)</option>
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold text-text-secondary uppercase">Valor</label>
                <div className="relative">
                  {newCoupon.discount_type === 'percentage' ? (
                    <Percent size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary" />
                  ) : (
                    <DollarSign size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary" />
                  )}
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-border-default bg-surface-white text-text-primary focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary"
                    placeholder="Ej: 20"
                    value={newCoupon.discount_value}
                    onChange={(e) => setNewCoupon({ ...newCoupon, discount_value: e.target.value })}
                  />
                </div>
              </div>
              
              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold text-text-secondary uppercase">Límite de usos</label>
                <input
                  type="number"
                  min="1"
                  className="w-full px-3 py-2 rounded-lg border border-border-default bg-surface-white text-text-primary focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary"
                  placeholder="Ilimitado"
                  value={newCoupon.usage_limit}
                  onChange={(e) => setNewCoupon({ ...newCoupon, usage_limit: e.target.value })}
                />
              </div>

              <div className="flex flex-col gap-1 md:col-span-2">
                <label className="text-xs font-bold text-text-secondary uppercase flex items-center gap-1">
                  <Calendar size={12} /> Válido Desde (Opcional)
                </label>
                <input
                  type="text"
                  placeholder="DD/MM/YYYY HH:MM"
                  className="w-full px-3 py-2 rounded-lg border border-border-default bg-surface-white text-text-primary focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary"
                  value={newCoupon.valid_from}
                  onChange={(e) => setNewCoupon({ ...newCoupon, valid_from: e.target.value })}
                />
              </div>

              <div className="flex flex-col gap-1 md:col-span-2">
                <label className="text-xs font-bold text-text-secondary uppercase flex items-center gap-1">
                  <Calendar size={12} /> Válido Hasta (Opcional)
                </label>
                <input
                  type="text"
                  placeholder="DD/MM/YYYY HH:MM"
                  className="w-full px-3 py-2 rounded-lg border border-border-default bg-surface-white text-text-primary focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary"
                  value={newCoupon.valid_until}
                  onChange={(e) => setNewCoupon({ ...newCoupon, valid_until: e.target.value })}
                />
              </div>
            </div>

            <div className="flex justify-end mt-2">
              <Button type="submit" disabled={creating} leftIcon={creating ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}>
                Crear Cupón
              </Button>
            </div>
          </form>

          {/* List of coupons */}
          <div className="flex flex-col gap-3">
            <h4 className="font-bold text-text-primary">Cupones Activos</h4>
            {loading ? (
              <div className="flex justify-center p-8"><Loader2 className="animate-spin text-brand-primary" /></div>
            ) : coupons.length === 0 ? (
              <div className="p-8 text-center text-text-tertiary bg-surface-base rounded-xl border border-dashed border-border-default">
                No hay cupones creados aún.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-border-default">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-surface-base border-b border-border-default">
                      <th className="p-3 text-xs font-bold uppercase tracking-wider text-text-secondary">Código</th>
                      <th className="p-3 text-xs font-bold uppercase tracking-wider text-text-secondary">Descuento</th>
                      <th className="p-3 text-xs font-bold uppercase tracking-wider text-text-secondary">Usos</th>
                      <th className="p-3 text-xs font-bold uppercase tracking-wider text-text-secondary">Validez</th>
                      <th className="p-3 text-xs font-bold uppercase tracking-wider text-text-secondary text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {coupons.map((coupon) => (
                      <tr key={coupon.id} className="border-b border-border-light hover:bg-surface-base/50">
                        <td className="p-3 font-mono font-bold text-brand-primary">{coupon.code}</td>
                        <td className="p-3 font-medium text-text-primary">
                          {coupon.discount_type === 'percentage' ? `${coupon.discount_value}%` : `$${coupon.discount_value}`}
                        </td>
                        <td className="p-3 text-sm text-text-secondary">
                          {coupon.times_used} / {coupon.usage_limit || '∞'}
                        </td>
                        <td className="p-3 text-sm text-text-secondary">
                          {coupon.valid_from ? new Date(coupon.valid_from).toLocaleString('es-AR') : 'Siempre'} - 
                          {coupon.valid_until ? new Date(coupon.valid_until).toLocaleString('es-AR') : 'Siempre'}
                        </td>
                        <td className="p-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleDelete(coupon.id)}
                            className="p-2 text-semantic-error hover:bg-semantic-error/10 rounded-lg transition-colors"
                            title="Eliminar"
                          >
                            <Trash2 size={16} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          
          <div className="flex justify-end pt-4 border-t border-border-default mt-auto">
            <Button variant="secondary" onClick={onClose}>Cerrar</Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
