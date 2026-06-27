import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';

export default function Splash() {
  const navigate = useNavigate();

  useEffect(() => {
    const timer = setTimeout(() => {
      navigate('/login');
    }, 2000);
    return () => clearTimeout(timer);
  }, [navigate]);

  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'var(--bg)' }}>
      <h1 style={{ fontSize: '42px', color: 'var(--primary)', marginBottom: '24px' }}>IdentifiKte</h1>
      <Loader2 size={32} className="spin" color="var(--text-soft)" />
    </div>
  );
}
