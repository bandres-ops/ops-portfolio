import { Link, useNavigate } from 'react-router-dom';

export default function Registro() {
  const navigate = useNavigate();

  const handleRegister = (e) => {
    e.preventDefault();
    navigate('/');
  };

  return (
    <div style={{ padding: '24px', minHeight: '100vh', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
      <h1 style={{ fontSize: '32px', marginBottom: '8px' }}>Crear Cuenta</h1>
      <p style={{ color: 'var(--text-soft)', marginBottom: '32px' }}>Únete para gestionar tus eventos.</p>

      <form onSubmit={handleRegister} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div>
          <label style={{ fontSize: '14px', color: 'var(--text-soft)' }}>Nombre Completo</label>
          <input type="text" placeholder="Juan Pérez" style={{ width: '100%', padding: '16px', borderRadius: '12px', border: '1px solid var(--border)', background: 'var(--surface)', color: 'white', marginTop: '8px' }} />
        </div>
        <div>
          <label style={{ fontSize: '14px', color: 'var(--text-soft)' }}>Email</label>
          <input type="email" placeholder="tu@email.com" style={{ width: '100%', padding: '16px', borderRadius: '12px', border: '1px solid var(--border)', background: 'var(--surface)', color: 'white', marginTop: '8px' }} />
        </div>
        <div>
          <label style={{ fontSize: '14px', color: 'var(--text-soft)' }}>Contraseña</label>
          <input type="password" placeholder="••••••••" style={{ width: '100%', padding: '16px', borderRadius: '12px', border: '1px solid var(--border)', background: 'var(--surface)', color: 'white', marginTop: '8px' }} />
        </div>
        
        <button type="submit" style={{ background: 'linear-gradient(to right, var(--primary), var(--secondary))', padding: '16px', borderRadius: '16px', fontWeight: 600, marginTop: '16px' }}>
          Registrarme
        </button>
      </form>

      <p style={{ textAlign: 'center', marginTop: '32px', color: 'var(--text-soft)' }}>
        ¿Ya tienes cuenta? <Link to="/login" style={{ color: 'var(--primary)' }}>Ingresa</Link>
      </p>
    </div>
  );
}
