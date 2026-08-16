import { useState, useEffect } from 'react';
import { Eye, EyeOff, RefreshCw, KeyRound, AlertCircle } from 'lucide-react';
import { Dialog } from '../ui/Dialog';
import { Button } from '../ui/Button';

export default function ResetPasswordModal({ isOpen, onClose, onConfirm, staffName, loading }) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  const generateRandomPassword = () => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()_+';
    let newPassword = '';
    newPassword += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[Math.floor(Math.random() * 26)];
    newPassword += 'abcdefghijklmnopqrstuvwxyz'[Math.floor(Math.random() * 26)];
    newPassword += '0123456789'[Math.floor(Math.random() * 10)];
    newPassword += '!@#$%^&*()_+'[Math.floor(Math.random() * 12)];
    
    for (let i = 4; i < 12; i++) {
      newPassword += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    
    newPassword = newPassword.split('').sort(() => 0.5 - Math.random()).join('');
    
    setPassword(newPassword);
    setShowPassword(true);
    setError('');
  };

  useEffect(() => {
    if (isOpen) {
      setPassword('');
      setShowPassword(false);
      setError('');
    }
  }, [isOpen]);

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    
    if (password.trim() === '') {
      generateRandomPassword();
      return;
    }

    if (password.length < 8) {
      setError('La contraseña debe tener al menos 8 caracteres.');
      return;
    }

    onConfirm(password);
  };

  return (
    <Dialog 
      isOpen={isOpen} 
      onClose={() => !loading && onClose()} 
      size="small"
      title="Restablecer contraseña"
      className="md:max-w-[440px]"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-6">
        <div className="text-sm text-text-secondary">
          Estás por restablecer la contraseña de <strong className="text-text-primary">{staffName}</strong>. 
          Ingresá una nueva contraseña o generá una segura al azar.
        </div>

        {error && (
          <div className="flex items-center gap-2 p-3 text-sm text-danger bg-semantic-error/10 border border-semantic-error/20 rounded-md">
            <AlertCircle size={16} className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-3">
          <label className="text-xs font-bold text-text-secondary uppercase tracking-wider">
            Nueva Contraseña
          </label>
          <div className="relative">
            <KeyRound size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError('');
              }}
              placeholder="Ej: M!p4ssw0rd2024"
              className="w-full pl-10 pr-10 py-2.5 bg-input-background border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:ring-1 focus:ring-brand-primary placeholder:text-text-muted"
              disabled={loading}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
              disabled={loading}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>

          <button
            type="button"
            onClick={generateRandomPassword}
            className="flex items-center gap-2 text-xs font-semibold text-brand-primary hover:text-brand-hover transition-colors"
            disabled={loading}
          >
            <RefreshCw size={14} />
            Generar contraseña segura aleatoria
          </button>
        </div>

        <div className="flex justify-end gap-3 mt-2 pt-5 border-t border-border">
          <Button type="button" variant="secondary" onClick={onClose} disabled={loading}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" isLoading={loading}>
            {password.trim() === '' ? 'Generar y Guardar' : 'Guardar Contraseña'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
