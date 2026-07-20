import { useState, useEffect } from 'react';
import { User, Settings, Shield, Clock, Sliders, HardDrive, LogOut, ChevronRight, ChevronLeft, Save, Trash2, Download, Smartphone, Bell, Globe, Search, X, QrCode, Receipt, Calendar } from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import api from '../services/api';
import { EmptyState } from '../components/ui/EmptyState';

export default function Profile() {
  const { user, logout } = useAuth();
  const { toast } = useToast();
  const [activeSection, setActiveSection] = useState('menu'); // menu, personal, security, history, preferences, account
  const [loading, setLoading] = useState(false);
  const [profileData, setProfileData] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [history, setHistory] = useState({ activeTickets: [], upcomingEvents: [], pastEvents: [], allPurchases: [] });
  const [historyFilter, setHistoryFilter] = useState('all');
  const [historySearch, setHistorySearch] = useState('');
  const [selectedReceipt, setSelectedReceipt] = useState(null);
  
  // Forms state
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [passwords, setPasswords] = useState({ current: '', new: '', confirm: '' });

  useEffect(() => {
    if (activeSection !== 'menu') {
      fetchSectionData(activeSection);
    }
  }, [activeSection]);

  const fetchSectionData = async (section) => {
    setLoading(true);
    try {
      if (section === 'personal' || section === 'preferences') {
        const { data } = await api.get('/api/attendee/profile/me');
        setProfileData(data.data);
        setFullName(data.data.fullName);
      } else if (section === 'security') {
        const { data } = await api.get('/api/attendee/auth/sessions');
        setSessions(data.data.sessions);
      } else if (section === 'history') {
        const { data } = await api.get('/api/attendee/profile/history');
        setHistory(data.data);
      }
    } catch (err) {
      console.error('Error fetching section data', err);
    } finally {
      setLoading(false);
    }
  };

  const categorizedHistory = (() => {
    const all = history.allPurchases || [];
    const now = new Date();

    return all.map(item => {
      const isPast = new Date(item.end_date) < now;
      let _status;

      // FIX: mirrors Wallet.jsx — correct precedence, refunded is its own state
      if (['rejected', 'cancelled', 'charged_back'].includes(item.payment_status)) {
        _status = 'cancelled';
      } else if (item.payment_status === 'refunded') {
        _status = 'refunded';
      } else if (item.payment_status === 'pending') {
        _status = 'pending';
      } else if (item.payment_status === 'paid' && item.checked_in) {
        _status = 'used';
      } else if (item.payment_status === 'paid' && isPast) {
        _status = 'past';
      } else if (item.payment_status === 'paid') {
        _status = 'upcoming';
      } else {
        _status = 'unknown';
      }

      return { ...item, _status };
    }).filter(item => {
      if (historySearch && !item.event_name?.toLowerCase().includes(historySearch.toLowerCase())) {
        return false;
      }
      if (historyFilter === 'all') return true;
      return item._status === historyFilter;
    });
  })();


  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    try {
      await api.put('/api/attendee/profile/me', { fullName });
      toast.success('Perfil actualizado correctamente');
    } catch (err) {
      toast.error('Error al actualizar tu perfil');
    }
  };

  const handleUpdatePassword = async (e) => {
    e.preventDefault();
    if (passwords.new !== passwords.confirm) {
      toast.error('Las contraseñas no coinciden');
      return;
    }
    try {
      await api.put('/api/attendee/profile/password', { 
        currentPassword: passwords.current, 
        newPassword: passwords.new 
      });
      toast.success('Contraseña actualizada. Por favor inicia sesión nuevamente.');
      logout();
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Error al cambiar contraseña');
    }
  };

  const handleRevokeSession = async (familyId) => {
    try {
      await api.delete(`/api/attendee/auth/sessions/${familyId}`);
      setSessions(sessions.filter(s => s.family_id !== familyId));
      toast.success('Sesión revocada exitosamente');
    } catch (err) {
      toast.error('Error al revocar la sesión');
    }
  };

  const handleRevokeAllSessions = async () => {
    if (!confirm('¿Estás seguro de cerrar todas las sesiones, incluyendo esta?')) return;
    try {
      await api.delete('/api/attendee/auth/sessions/all');
      toast.success('Sesiones cerradas exitosamente');
      logout();
    } catch (err) {
      toast.error('Error al cerrar las sesiones');
    }
  };

  const handleExportData = async () => {
    try {
      const { data } = await api.get('/api/attendee/profile/export');
      const blob = new Blob([JSON.stringify(data.data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `identifikte_data_${user.id}.json`;
      a.click();
      toast.success('Tus datos han sido exportados');
    } catch (err) {
      toast.error('Error al exportar datos');
    }
  };

  const handleDeleteAccount = async () => {
    if (!confirm('¿Estás SEGURO de eliminar tu cuenta? Esta acción es irreversible y anonimizará tus datos.')) return;
    try {
      await api.delete('/api/attendee/profile/account');
      toast.success('Cuenta eliminada.');
      logout();
    } catch (err) {
      toast.error('Error al eliminar la cuenta');
    }
  };

  const renderMenu = () => (
    <>
      <header className="text-center mb-8 mt-4 flex flex-col items-center">
        <div className="w-24 h-24 bg-brand-primary/10 rounded-full mb-4 flex items-center justify-center border-2 border-brand-primary shadow-[0_0_15px_rgba(34,197,94,0.2)]">
          <User size={48} className="text-brand-primary" />
        </div>
        <h1 className="text-2xl font-black text-text-primary">{user?.fullName || 'Asistente'}</h1>
        <p className="text-text-secondary mt-1 font-medium">{user?.email || ''}</p>
      </header>

      <div className="flex flex-col gap-3">
        {[
          { id: 'personal', icon: User, label: 'Datos Personales' },
          { id: 'security', icon: Shield, label: 'Seguridad y Sesiones' },
          { id: 'history', icon: Clock, label: 'Mis Entradas e Historial' },
          { id: 'account', icon: HardDrive, label: 'Gestión de Cuenta' },
        ].map((item) => (
          <button key={item.id} onClick={() => setActiveSection(item.id)} className="block group w-full text-left">
            <Card className="flex items-center justify-between p-5 hover:border-brand-primary hover:bg-brand-primary/5 transition-colors">
              <div className="flex items-center gap-4">
                <div className="p-2 bg-surface-overlay rounded-lg text-text-secondary group-hover:text-brand-primary group-hover:bg-brand-primary/10 transition-colors">
                  <item.icon size={22} />
                </div>
                <span className="text-base font-bold text-text-primary">{item.label}</span>
              </div>
              <ChevronRight size={20} className="text-text-tertiary group-hover:text-brand-primary transition-colors" />
            </Card>
          </button>
        ))}
      </div>

      <button 
        onClick={() => logout()} 
        className="w-full mt-8 bg-semantic-error/10 text-semantic-error p-5 rounded-2xl flex items-center justify-center gap-2 text-base font-bold hover:bg-semantic-error/20 transition-colors"
      >
        <LogOut size={20} /> Cerrar Sesión
      </button>
    </>
  );

  const renderHeader = (title) => (
    <div className="flex items-center mb-6 mt-2">
      <button onClick={() => setActiveSection('menu')} className="p-2 -ml-2 text-text-secondary hover:text-brand-primary transition-colors">
        <ChevronLeft size={24} />
      </button>
      <h2 className="text-xl font-black text-text-primary ml-2">{title}</h2>
    </div>
  );

  return (
    <MobileShell>
      {activeSection === 'menu' && renderMenu()}

      {activeSection === 'personal' && (
        <div className="pb-8">
          {renderHeader('Datos Personales')}
          <form onSubmit={handleUpdateProfile} className="space-y-4">
            <Input label="Nombre Completo" value={fullName} onChange={e => setFullName(e.target.value)} required />
            <Input label="Correo Electrónico" value={profileData?.email || ''} disabled />
            <Button type="submit" className="w-full mt-4" icon={Save}>Guardar Cambios</Button>
          </form>
        </div>
      )}

      {activeSection === 'security' && (
        <div className="pb-8">
          {renderHeader('Seguridad')}
          
          <div className="mb-8">
            <h3 className="text-sm font-bold text-text-secondary uppercase tracking-wider mb-4">Cambiar Contraseña</h3>
            <form onSubmit={handleUpdatePassword} className="space-y-4">
              <Input type="password" label="Contraseña Actual" value={passwords.current} onChange={e => setPasswords({...passwords, current: e.target.value})} required />
              <Input type="password" label="Nueva Contraseña" value={passwords.new} onChange={e => setPasswords({...passwords, new: e.target.value})} required />
              <Input type="password" label="Confirmar Contraseña" value={passwords.confirm} onChange={e => setPasswords({...passwords, confirm: e.target.value})} required />
              <Button type="submit" className="w-full" variant="outline">Actualizar Contraseña</Button>
            </form>
          </div>

          <div>
            <h3 className="text-sm font-bold text-text-secondary uppercase tracking-wider mb-4">Dispositivos Conectados</h3>
            {loading ? <p>Cargando...</p> : (
              <div className="space-y-3">
                {sessions.map(s => (
                  <Card key={s.id} className="p-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <Smartphone size={20} className={s.isCurrent ? "text-brand-primary" : "text-text-tertiary"} />
                      <div>
                        <p className="text-sm font-bold text-text-primary">{s.last_ip}</p>
                        <p className="text-xs text-text-secondary line-clamp-1">{s.last_user_agent}</p>
                        {s.isCurrent && <span className="text-[10px] bg-brand-primary/20 text-brand-primary px-2 py-0.5 rounded mt-1 inline-block">Actual</span>}
                      </div>
                    </div>
                    {!s.isCurrent && (
                      <button onClick={() => handleRevokeSession(s.family_id)} className="p-2 text-semantic-error hover:bg-semantic-error/10 rounded-lg">
                        <LogOut size={16} />
                      </button>
                    )}
                  </Card>
                ))}
                {sessions.length > 1 && (
                  <Button variant="danger" onClick={handleRevokeAllSessions} className="w-full mt-4">
                    Cerrar Todas las Sesiones
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {activeSection === 'history' && (
        <div className="pb-8">
          {renderHeader('Mis Eventos')}
          
          <div className="mb-4 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary" size={20} />
            <input 
              type="text"
              placeholder="Buscar evento..."
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              className="w-full bg-surface-elevated border border-border-default rounded-xl pl-10 pr-4 py-2.5 text-sm text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-2 focus:ring-brand-primary"
            />
          </div>

          <div className="flex overflow-x-auto gap-2 pb-4 mb-2 scrollbar-hide -mx-6 px-6">
            {[
              { id: 'all', label: 'Todos' },
              { id: 'upcoming', label: 'Próximos' },
              { id: 'pending', label: 'Pendientes' },
              { id: 'used', label: 'Usados' },
              { id: 'past', label: 'Pasados' },
              { id: 'cancelled', label: 'Cancelados' }
            ].map(filter => (
              <button
                key={filter.id}
                onClick={() => setHistoryFilter(filter.id)}
                className={`whitespace-nowrap px-4 py-1.5 rounded-full text-sm font-bold transition-colors ${
                  historyFilter === filter.id 
                    ? 'bg-brand-primary text-[#0a0a0a]' 
                    : 'bg-surface-elevated text-text-secondary hover:text-text-primary'
                }`}
              >
                {filter.label}
              </button>
            ))}
          </div>
          
          <div className="space-y-3">
            {categorizedHistory.length === 0 ? (
              <div className="mt-8"><EmptyState icon={Calendar} title="Sin eventos" message="A�n no has asistido a ning�n evento." /></div>
            ) : (
              categorizedHistory.map(item => {
                const isUpcoming = item._status === 'upcoming';
                const isCancelled = item._status === 'cancelled';
                const isPast = item._status === 'past';
                const isUsed = item._status === 'used';
                const isPending = item._status === 'pending';
                
                return (
                  <button 
                    key={item.id} 
                    onClick={() => setSelectedReceipt(item)}
                    className="w-full text-left outline-none focus-visible:ring-2 focus-visible:ring-brand-primary rounded-2xl block"
                  >
                    <Card className={`p-4 transition-all hover:border-brand-primary/50 relative overflow-hidden ${
                      isCancelled ? 'opacity-60 grayscale' : isPast ? 'opacity-80' : ''
                    }`}>
                      {isUpcoming && <div className="absolute top-0 left-0 w-1 h-full bg-brand-primary" />}
                      {isPending && <div className="absolute top-0 left-0 w-1 h-full bg-semantic-warning" />}
                      <div className="flex justify-between items-start mb-2">
                        <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md ${
                          isUpcoming ? 'bg-brand-primary/20 text-brand-primary' :
                          isPending ? 'bg-semantic-warning/20 text-semantic-warning-dark' :
                          isUsed ? 'bg-brand-secondary/20 text-brand-secondary' :
                          isCancelled ? 'bg-semantic-error/20 text-semantic-error' :
                          'bg-text-tertiary/20 text-text-secondary'
                        }`}>
                          {isUpcoming ? 'Activo' : isPending ? 'Pago Pendiente' : isUsed ? 'Usado' : isCancelled ? 'Cancelado/Rechazado' : 'Finalizado'}
                        </span>
                        <span className="text-xs text-text-tertiary font-mono">{new Date(item.created_at).toLocaleDateString()}</span>
                      </div>
                      <h4 className="font-bold text-lg leading-tight mb-1 text-text-primary">{item.event_name}</h4>
                      <p className="text-sm text-text-secondary line-clamp-1">{item.location || 'Ubicación'}</p>
                      <div className="mt-3 flex justify-between items-center">
                        <span className="font-bold text-sm text-text-primary">${Number(item.ticket_price || 0).toLocaleString()}</span>
                        <div className="flex items-center gap-1 text-brand-primary text-xs font-bold bg-brand-primary/10 px-2 py-1 rounded-lg">
                          <Receipt size={14} /> Ver Recibo
                        </div>
                      </div>
                    </Card>
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}

      {selectedReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="w-full max-w-sm bg-surface-base text-text-primary rounded-[2rem] p-6 shadow-2xl relative overflow-hidden animate-in zoom-in-95 duration-200 border border-border-default">
            <button 
              onClick={() => setSelectedReceipt(null)}
              className="absolute top-4 right-4 p-2 text-text-secondary hover:text-text-primary bg-surface-elevated rounded-full transition-colors z-20 outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
            >
              <X size={20} />
            </button>
            <div className="text-center mt-4 mb-6">
              <div className="w-12 h-12 bg-brand-primary/10 text-brand-primary rounded-full flex items-center justify-center mx-auto mb-3">
                <Receipt size={24} />
              </div>
              <h2 className="text-xl font-black">{selectedReceipt.event_name}</h2>
              <p className="text-sm text-text-secondary mt-1 uppercase tracking-wider">{selectedReceipt._status === 'upcoming' ? 'COMPROBANTE ACTIVO' : 'COMPROBANTE HISTÓRICO'}</p>
            </div>
            
            <div className="bg-surface-elevated rounded-2xl p-4 space-y-3 mb-6">
              <div className="flex justify-between items-center border-b border-border-default pb-3">
                <span className="text-sm text-text-secondary">Fecha de Compra</span>
                <span className="text-sm font-bold">{new Date(selectedReceipt.created_at).toLocaleDateString()}</span>
              </div>
              <div className="flex justify-between items-center border-b border-border-default pb-3">
                <span className="text-sm text-text-secondary">Estado Pago</span>
                <span className="text-sm font-bold uppercase">{selectedReceipt.payment_status}</span>
              </div>
              <div className="flex justify-between items-center border-b border-border-default pb-3">
                <span className="text-sm text-text-secondary">Tipo de Ticket</span>
                <span className="text-sm font-bold">{selectedReceipt.ticket_type}</span>
              </div>
              <div className="flex justify-between items-center pt-1">
                <span className="text-sm text-text-secondary">Total Pagado</span>
                <span className="text-lg font-black text-brand-primary">${Number(selectedReceipt.ticket_price || 0).toLocaleString()}</span>
              </div>
            </div>

            {selectedReceipt._status === 'upcoming' && (
              <p className="text-center text-sm text-text-secondary mb-6 px-4">
                Para ingresar al evento, debes presentar el Código QR desde tus Entradas.
              </p>
            )}

            <button
              onClick={() => setSelectedReceipt(null)}
              className="w-full py-3 bg-surface-elevated hover:bg-border-default text-text-primary rounded-xl font-bold text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
            >
              Cerrar Comprobante
            </button>
          </div>
        </div>
      )}

      {activeSection === 'account' && (
        <div className="pb-8">
          {renderHeader('Gestión de Cuenta')}
          <div className="space-y-4">
            <Card className="p-5">
              <h3 className="font-bold mb-2">Exportar mis datos</h3>
              <p className="text-sm text-text-secondary mb-4">Descarga un archivo JSON con toda tu información personal y registro de compras.</p>
              <Button onClick={handleExportData} icon={Download} variant="outline" className="w-full">Exportar Datos</Button>
            </Card>
            
            <Card className="p-5 border-semantic-error/30 bg-semantic-error/5">
              <h3 className="font-bold text-semantic-error mb-2">Zona de Peligro</h3>
              <p className="text-sm text-text-secondary mb-4">Eliminar tu cuenta es irreversible. Tus compras pasadas serán anonimizadas.</p>
              <Button onClick={handleDeleteAccount} icon={Trash2} variant="danger" className="w-full">Eliminar Cuenta</Button>
            </Card>
          </div>
        </div>
      )}
    </MobileShell>
  );
}

