import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Loader2 } from 'lucide-react';

export default function Login() {
  const navigate = useNavigate();
  const { login } = useAuth();
  
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.error?.message || err.message || 'Error al iniciar sesión');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ padding: '24px', minHeight: '100vh', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
      <h1 style={{ fontSize: '32px', marginBottom: '8px' }}>Bienvenido</h1>
      <p style={{ color: 'var(--text-soft)', marginBottom: '32px' }}>Ingresa para ver tus entradas.</p>

      <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div>
          <label style={{ fontSize: '14px', color: 'var(--text-soft)' }}>Email</label>
          <input 
            type="email" 
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="tu@email.com" 
            required
            style={{ width: '100%', padding: '16px', borderRadius: '12px', border: '1px solid var(--border)', background: 'var(--surface)', color: 'white', marginTop: '8px' }} 
          />
        </div>
        <div>
          <label style={{ fontSize: '14px', color: 'var(--text-soft)' }}>Contraseña</label>
          <input 
            type="password" 
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••" 
            required
            style={{ width: '100%', padding: '16px', borderRadius: '12px', border: '1px solid var(--border)', background: 'var(--surface)', color: 'white', marginTop: '8px' }} 
          />
        </div>
        
        {error && <div style={{ background: 'rgba(239, 68, 68, 0.1)', color: 'var(--danger)', padding: '12px', borderRadius: '8px', fontSize: '14px' }}>{error}</div>}

        <button type="submit" disabled={loading} style={{ background: 'linear-gradient(to right, var(--primary), var(--secondary))', padding: '16px', borderRadius: '16px', fontWeight: 600, marginTop: '16px', display: 'flex', justifyContent: 'center', gap: '8px' }}>
          {loading ? <Loader2 className="spin" size={20} /> : 'Ingresar'}
        </button>
      </form>

      <p style={{ textAlign: 'center', marginTop: '32px', color: 'var(--text-soft)' }}>
        ¿No tienes cuenta? <Link to="/registro" style={{ color: 'var(--primary)' }}>Regístrate</Link>
      </p>
    </div>
  );
}
