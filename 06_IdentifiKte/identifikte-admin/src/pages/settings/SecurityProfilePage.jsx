import { useState, useEffect } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import api from '../../services/api';
import { Shield, KeyRound, AlertTriangle, Loader2, CheckCircle2, Lock, Mail, Info, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { getLandingRoute } from '../../utils/access';

export default function SecurityProfilePage({ onClose }) {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const closeSecurity = onClose || (() => navigate(getLandingRoute(user)));
  const [loading, setLoading] = useState(false);
  
  const [mfaEnabled, setMfaEnabled] = useState(user?.mfa_enabled || false);
  const [setupData, setSetupData] = useState(null);
  const [mfaCode, setMfaCode] = useState('');
  const [password, setPassword] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState(null);

  // Email update state
  const [newEmail, setNewEmail] = useState('');
  const [emailChangePassword, setEmailChangePassword] = useState('');
  const [emailChangeMfaCode, setEmailChangeMfaCode] = useState('');
  const [updatingEmail, setUpdatingEmail] = useState(false);

  // Re-sync with user context if it changes
  useEffect(() => {
    if (user && user.mfa_enabled !== undefined) {
      setMfaEnabled(user.mfa_enabled);
    }
  }, [user]);

  const startSetup = async () => {
    try {
      setLoading(true);
      const { data } = await api.post('/api/auth/mfa/setup');
      setSetupData(data.data);
      setRecoveryCodes(null);
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Error al iniciar la configuración de MFA');
    } finally {
      setLoading(false);
    }
  };

  const enableMfa = async (e) => {
    e.preventDefault();
    if (!setupData || !mfaCode) return;
    try {
      setLoading(true);
      const { data } = await api.post('/api/auth/mfa/enable', {
        setupToken: setupData.setupToken,
        code: mfaCode
      });
      setMfaEnabled(true);
      setSetupData(null);
      setMfaCode('');
      setRecoveryCodes(data.data.recoveryCodes);
      toast.success('Autenticación de dos factores habilitada correctamente.');
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Código incorrecto');
    } finally {
      setLoading(false);
    }
  };

  const disableMfa = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);
      await api.post('/api/auth/mfa/disable', {
        password,
        code: mfaCode
      });
      setMfaEnabled(false);
      setPassword('');
      setMfaCode('');
      toast.success('Autenticación de dos factores deshabilitada.');
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Error al deshabilitar 2FA');
    } finally {
      setLoading(false);
    }
  };

  const updateEmail = async (e) => {
    e.preventDefault();
    if (!newEmail || newEmail === user?.email) return;
    try {
      setUpdatingEmail(true);
      const { data } = await api.patch('/api/auth/profile/email', {
        email: newEmail,
        password: emailChangePassword,
        ...(mfaEnabled ? { mfaCode: emailChangeMfaCode } : {}),
      });
      toast.success(data.message || 'Revisá ambos correos para confirmar o cancelar el cambio.');
      setNewEmail('');
      setEmailChangePassword('');
      setEmailChangeMfaCode('');
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Error al actualizar el correo');
    } finally {
      setUpdatingEmail(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex min-h-screen items-center justify-center bg-background/80 p-3 font-sans text-text-primary backdrop-blur-sm sm:p-6">
      <div
        className="relative flex max-h-[calc(100vh-1.5rem)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-2xl sm:max-h-[calc(100vh-3rem)]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="security-profile-title"
      >
        <div className="flex shrink-0 items-center justify-end border-b border-border bg-surface/80 p-3 sm:p-4">
          <div className="flex items-center gap-3">
            <img src="/identifikte-logo-blanco.svg" alt="IdentifiKTe" className="hidden h-5 opacity-70 sm:block" />
            <button
              onClick={closeSecurity}
              className="rounded-lg p-2 text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary"
              aria-label="Cerrar seguridad de la cuenta"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="min-h-0 overflow-y-auto p-4 md:p-8">
      <div className="mb-8">
        <h1 id="security-profile-title" className="text-2xl font-bold text-text-primary flex items-center gap-2">
          <Shield className="text-[#00E887]" size={28} />
          Seguridad de la Cuenta
        </h1>
        <p className="text-text-secondary mt-1">
          Gestiona las opciones de seguridad y la autenticación de dos factores (2FA).
        </p>
      </div>

      <div className="bg-surface border border-border rounded-xl p-6 mb-8">
        <div className="flex items-start gap-4">
          <div className={`p-3 rounded-xl ${mfaEnabled ? 'bg-[#00E887]/10 text-[#00E887]' : 'bg-surface-hover text-text-muted'}`}>
            <Lock size={24} />
          </div>
          <div className="flex-1">
            <h3 className="text-lg font-semibold text-text-primary">
              Autenticación de Dos Factores (2FA)
            </h3>
            <p className="text-sm text-text-secondary mt-1 max-w-2xl">
              Agrega una capa adicional de seguridad a tu cuenta. Cuando inicies sesión, deberás proporcionar un código generado por tu aplicación autenticadora.
            </p>

            <div className="mt-6">
              {!mfaEnabled && !setupData && (
                <button
                  onClick={startSetup}
                  disabled={loading}
                  className="px-4 py-2 bg-[#00E887] text-[#151719] font-semibold rounded-lg hover:bg-[#1ee690] hover:shadow-[0_0_15px_rgba(0,232,135,0.2)] transition-all flex items-center gap-2"
                >
                  {loading ? <Loader2 size={16} className="animate-spin" /> : <KeyRound size={16} />}
                  Configurar 2FA
                </button>
              )}

              {mfaEnabled && !recoveryCodes && (
                <div className="space-y-6">
                  <div className="flex items-center gap-2 text-[#00E887] font-medium bg-[#00E887]/10 border border-[#00E887]/20 px-4 py-3 rounded-lg inline-flex">
                    <CheckCircle2 size={18} />
                    La autenticación de dos factores está habilitada
                  </div>

                  <form onSubmit={disableMfa} className="p-5 border border-border rounded-xl max-w-md space-y-4">
                    <h4 className="font-semibold text-text-primary">Deshabilitar 2FA</h4>
                    <p className="text-xs text-text-muted">Para deshabilitar 2FA, por favor ingresa tu contraseña y un código de autenticación válido.</p>
                    
                    <div>
                      <label className="block text-[13px] font-semibold text-[#C5CCCE] mb-1">Contraseña</label>
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full h-10 bg-input-background border border-border rounded-lg px-3 text-sm focus:outline-none focus:border-semantic-error"
                        required
                      />
                    </div>
                    
                    <div>
                      <label className="block text-[13px] font-semibold text-[#C5CCCE] mb-1">Código de Autenticación</label>
                      <input
                        type="text"
                        value={mfaCode}
                        onChange={(e) => setMfaCode(e.target.value)}
                        placeholder="000000"
                        className="w-full h-10 bg-input-background border border-border rounded-lg px-3 text-sm focus:outline-none focus:border-semantic-error"
                        required
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      className="px-4 py-2 bg-semantic-error/10 text-semantic-error border border-semantic-error/20 font-medium rounded-lg hover:bg-semantic-error/20 transition-colors flex items-center gap-2"
                    >
                      {loading && <Loader2 size={16} className="animate-spin" />}
                      Deshabilitar 2FA
                    </button>
                  </form>
                </div>
              )}

              {setupData && !mfaEnabled && (
                <div className="border border-border rounded-xl p-5 md:p-8 max-w-2xl bg-surface-hover/30">
                  <h4 className="text-lg font-semibold text-text-primary mb-4">Configuración de 2FA</h4>
                  
                  <div className="grid md:grid-cols-2 gap-8">
                    <div className="space-y-4">
                      <p className="text-sm text-text-secondary">
                        1. Instala una aplicación autenticadora (como Google Authenticator, Aegis o Authy) en tu teléfono móvil.
                      </p>
                      <p className="text-sm text-text-secondary">
                        2. Escanea este código QR con la aplicación.
                      </p>
                      
                      <div className="bg-white p-4 rounded-lg inline-block mx-auto border-4 border-white">
                        <QRCodeSVG value={setupData.otpauthUrl} size={160} />
                      </div>
                      
                      <div>
                        <p className="text-xs text-text-muted mb-1">¿No puedes escanear el QR?</p>
                        <p className="text-xs font-mono bg-background p-2 border border-border rounded text-text-primary break-all">
                          {setupData.secret}
                        </p>
                      </div>
                    </div>
                    
                    <div>
                      <p className="text-sm text-text-secondary mb-4">
                        3. Ingresa el código de 6 dígitos generado por tu aplicación para verificar la configuración.
                      </p>
                      <form onSubmit={enableMfa} className="space-y-4">
                        <div>
                          <label className="block text-[13px] font-semibold text-[#C5CCCE] mb-1">
                            Código de Autenticación
                          </label>
                          <input
                            type="text"
                            value={mfaCode}
                            onChange={(e) => setMfaCode(e.target.value)}
                            placeholder="000 000"
                            className="w-full h-12 bg-input-background border border-border hover:border-[#3A4043] rounded-[10px] px-4 text-center text-xl tracking-widest font-mono text-text-primary focus:outline-none focus:border-[#00E887] transition-all"
                            required
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={loading}
                          className="w-full h-10 bg-[#00E887] text-[#151719] font-bold rounded-lg hover:bg-[#1ee690] transition-colors flex items-center justify-center gap-2"
                        >
                          {loading && <Loader2 size={16} className="animate-spin" />}
                          Verificar y Activar
                        </button>
                        <button
                          type="button"
                          onClick={() => setSetupData(null)}
                          className="w-full h-10 text-text-muted hover:text-text-primary transition-colors text-sm font-medium"
                        >
                          Cancelar
                        </button>
                      </form>
                    </div>
                  </div>
                </div>
              )}

              {recoveryCodes && (
                <div className="border border-semantic-warning/30 bg-semantic-warning/5 rounded-xl p-6 max-w-2xl mt-6">
                  <div className="flex items-start gap-3 mb-4">
                    <AlertTriangle className="text-semantic-warning mt-1" size={20} />
                    <div>
                      <h4 className="text-lg font-semibold text-text-primary">Códigos de Recuperación</h4>
                      <p className="text-sm text-text-secondary mt-1">
                        Guarda estos códigos en un lugar seguro (como un gestor de contraseñas). Son la única forma de acceder a tu cuenta si pierdes tu dispositivo autenticador. <strong>No se volverán a mostrar.</strong>
                      </p>
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 my-6">
                    {recoveryCodes.map((code, idx) => (
                      <div key={idx} className="bg-background border border-border rounded font-mono text-center py-2 text-sm text-text-primary select-all">
                        {code}
                      </div>
                    ))}
                  </div>
                  
                  <button
                    onClick={() => setRecoveryCodes(null)}
                    className="px-4 py-2 bg-surface border border-border text-text-primary font-medium rounded-lg hover:bg-surface-hover transition-colors w-full"
                  >
                    Ya guardé mis códigos de recuperación
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* --- Email Update Section --- */}
        <div className="bg-bg-card border border-border rounded-2xl overflow-hidden mt-6">
          <div className="p-6 md:p-8 border-b border-border bg-surface/30">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-full bg-surface border border-border flex items-center justify-center text-text-primary">
                <Mail size={20} />
              </div>
              <h2 className="text-xl font-bold text-text-primary">Dirección de Correo</h2>
            </div>
            <p className="text-sm text-text-secondary max-w-2xl">
              Para proteger tu cuenta, confirmá tu contraseña (y 2FA si lo tenés activo). Te avisaremos al correo actual y el nuevo correo deberá confirmarse antes de aplicar el cambio.
            </p>
          </div>
          
          <div className="p-6 md:p-8">
            <div className="max-w-md">
              <div className="mb-6 p-4 bg-surface/50 border border-border rounded-xl">
                <p className="text-xs text-text-muted mb-1 font-semibold uppercase tracking-wider">Correo Actual</p>
                <p className="text-text-primary font-medium">{user?.email}</p>
                {user?.pending_email && (
                  <div className="mt-3 flex items-start gap-2 text-sm text-semantic-warning bg-semantic-warning/10 p-2 rounded border border-semantic-warning/20">
                    <Info size={16} className="mt-0.5 flex-shrink-0" />
                    <p>Tienes un cambio de correo pendiente a <strong>{user.pending_email}</strong>. Revisa la bandeja de entrada de ese correo para confirmar.</p>
                  </div>
                )}
              </div>

              <form onSubmit={updateEmail} className="space-y-4">
                <div>
                  <label className="block text-[13px] font-semibold text-[#C5CCCE] mb-1">Nuevo Correo Electrónico</label>
                  <input
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="nuevo@correo.com"
                    className="w-full h-10 bg-input-background border border-border rounded-lg px-3 text-sm focus:outline-none focus:border-[#00E887]"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[13px] font-semibold text-[#C5CCCE] mb-1">Contraseña actual</label>
                  <input
                    type="password"
                    value={emailChangePassword}
                    onChange={(e) => setEmailChangePassword(e.target.value)}
                    autoComplete="current-password"
                    className="w-full h-10 bg-input-background border border-border rounded-lg px-3 text-sm focus:outline-none focus:border-[#00E887]"
                    required
                  />
                </div>

                {mfaEnabled && (
                  <div>
                    <label className="block text-[13px] font-semibold text-[#C5CCCE] mb-1">Código de autenticación</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={emailChangeMfaCode}
                      onChange={(e) => setEmailChangeMfaCode(e.target.value.replace(/\s/g, ''))}
                      placeholder="000000"
                      className="w-full h-10 bg-input-background border border-border rounded-lg px-3 text-sm focus:outline-none focus:border-[#00E887]"
                      required
                    />
                  </div>
                )}

                <p className="text-xs leading-5 text-text-muted">Si no fuiste vos, el aviso que llega a tu correo actual permite cancelar el cambio de inmediato.</p>
                
                <button
                  type="submit"
                  disabled={updatingEmail || !newEmail || !emailChangePassword || (mfaEnabled && !emailChangeMfaCode) || newEmail === user?.email}
                  className="px-4 py-2 bg-surface border border-border text-text-primary font-medium rounded-lg hover:bg-surface-hover transition-colors flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {updatingEmail ? <Loader2 size={16} className="animate-spin" /> : null}
                  Solicitar Cambio de Correo
                </button>
              </form>
            </div>
          </div>
        </div>

      </div>
        </div>
      </div>
    </div>
  );
}
