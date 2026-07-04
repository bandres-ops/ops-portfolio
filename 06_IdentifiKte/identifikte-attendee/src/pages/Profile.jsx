import { useState, useEffect } from 'react';
import { User, Settings, Shield, Clock, Sliders, HardDrive, LogOut, ChevronRight, ChevronLeft, Save, Trash2, Download, Smartphone, Bell, Globe } from 'lucide-react';
import { MobileShell } from '../components/layout/MobileShell';
import { useAuth } from '../context/AuthContext';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import api from '../services/api';

export default function Profile() {
  const { user, logout } = useAuth();
  const [activeSection, setActiveSection] = useState('menu'); // menu, personal, security, history, preferences, account
  const [loading, setLoading] = useState(false);
  const [profileData, setProfileData] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [history, setHistory] = useState({ activeTickets: [], upcomingEvents: [], pastEvents: [], allPurchases: [] });
  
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

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    try {
      await api.put('/api/attendee/profile/me', { fullName });
      alert('Perfil actualizado');
    } catch (err) {
      alert('Error al actualizar');
    }
  };

  const handleUpdatePassword = async (e) => {
    e.preventDefault();
    if (passwords.new !== passwords.confirm) return alert('Las contraseñas no coinciden');
    try {
      await api.put('/api/attendee/profile/password', { 
        currentPassword: passwords.current, 
        newPassword: passwords.new 
      });
      alert('Contraseña actualizada. Por favor inicia sesión nuevamente.');
      logout();
    } catch (err) {
      alert(err.response?.data?.error?.message || 'Error al cambiar contraseña');
    }
  };

  const handleRevokeSession = async (familyId) => {
    try {
      await api.delete(`/api/attendee/auth/sessions/${familyId}`);
      setSessions(sessions.filter(s => s.family_id !== familyId));
    } catch (err) {
      alert('Error al cerrar la sesión');
    }
  };

  const handleRevokeAllSessions = async () => {
    if (!confirm('¿Estás seguro de cerrar todas las sesiones, incluyendo esta?')) return;
    try {
      await api.delete('/api/attendee/auth/sessions/all');
      logout();
    } catch (err) {
      alert('Error al cerrar las sesiones');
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
    } catch (err) {
      alert('Error al exportar datos');
    }
  };

  const handleDeleteAccount = async () => {
    if (!confirm('¿Estás SEGURO de eliminar tu cuenta? Esta acción es irreversible y anonimizará tus datos.')) return;
    try {
      await api.delete('/api/attendee/profile/account');
      alert('Cuenta eliminada.');
      logout();
    } catch (err) {
      alert('Error al eliminar la cuenta');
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
          { id: 'preferences', icon: Sliders, label: 'Preferencias' },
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
          {renderHeader('Historial')}
          
          <div className="space-y-8">
            <div>
              <h3 className="text-sm font-bold text-brand-primary uppercase tracking-wider mb-3">Entradas Activas</h3>
              {history.activeTickets.length === 0 ? <p className="text-text-secondary text-sm">No tienes entradas activas.</p> : (
                <div className="space-y-2">
                  {history.activeTickets.map(t => (
                    <Card key={t.id} className="p-4 border-l-4 border-l-brand-primary">
                      <p className="font-bold">{t.event_name}</p>
                      <p className="text-xs text-text-secondary mt-1">{new Date(t.start_date).toLocaleDateString()}</p>
                    </Card>
                  ))}
                </div>
              )}
            </div>
            
            <div>
              <h3 className="text-sm font-bold text-text-secondary uppercase tracking-wider mb-3">Eventos Pasados</h3>
              {history.pastEvents.length === 0 ? <p className="text-text-secondary text-sm">No hay eventos pasados.</p> : (
                <div className="space-y-2">
                  {history.pastEvents.map(t => (
                    <Card key={t.id} className="p-4 opacity-75">
                      <p className="font-bold">{t.event_name}</p>
                      <p className="text-xs text-text-secondary mt-1">{new Date(t.start_date).toLocaleDateString()}</p>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeSection === 'preferences' && (
        <div className="pb-8">
          {renderHeader('Preferencias')}
          <div className="space-y-4">
            <Card className="p-5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Globe className="text-brand-primary" size={20} />
                <span className="font-bold">Idioma</span>
              </div>
              <span className="text-text-secondary text-sm font-medium">Español (ES)</span>
            </Card>
            <Card className="p-5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Bell className="text-brand-primary" size={20} />
                <span className="font-bold">Notificaciones</span>
              </div>
              <span className="text-text-secondary text-sm font-medium">Activadas</span>
            </Card>
            <p className="text-xs text-text-secondary text-center mt-4">Estas configuraciones se expandirán en el futuro.</p>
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
