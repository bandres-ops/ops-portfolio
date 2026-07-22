import { useState, useEffect } from 'react';
import { Input } from './Input';
import { Calendar, Clock } from 'lucide-react';

export function DateTimeInput({ value, onChange, error, id, required }) {
  const [dateStr, setDateStr] = useState('');
  const [timeStr, setTimeStr] = useState('');

  // Sincronizar el valor inicial ISO con los campos locales
  useEffect(() => {
    if (value) {
      const d = new Date(value);
      if (!Number.isNaN(d.getTime())) {
        const day = String(d.getDate()).padStart(2, '0');
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const year = d.getFullYear();
        setDateStr(`${day}/${month}/${year}`);
        
        const hours = String(d.getHours()).padStart(2, '0');
        const mins = String(d.getMinutes()).padStart(2, '0');
        setTimeStr(`${hours}:${mins}`);
      }
    }
  }, [value]);

  const notifyChange = (dStr, tStr) => {
    // Si ambos están vacíos, enviar null
    if (!dStr && !tStr) {
      onChange({ target: { value: '' } });
      return;
    }
    
    // Si la fecha tiene el largo correcto, intentamos armar el ISO
    if (dStr.length === 10) {
      const [dd, mm, yyyy] = dStr.split('/');
      // default time a 00:00 si no se ingresó nada
      const time = tStr || '00:00';
      
      // Creamos la fecha local
      // En JS, si pasamos YYYY/MM/DD HH:MM lo parsea localmente en algunos navegadores
      // Pero mejor crearla a mano:
      const d = new Date(Number(yyyy), Number(mm) - 1, Number(dd), Number(time.split(':')[0]), Number(time.split(':')[1]));
      
      if (!Number.isNaN(d.getTime())) {
        onChange({ target: { value: d.toISOString() } });
        return;
      }
    }
    // Si la fecha está incompleta pero está tipeando, no rompemos el value superior aún
  };

  const handleDateChange = (e) => {
    let val = e.target.value.replace(/\D/g, ''); // solo números
    if (val.length > 8) val = val.slice(0, 8);
    
    let formatted = val;
    if (val.length > 2) {
      formatted = `${val.slice(0, 2)}/${val.slice(2)}`;
    }
    if (val.length > 4) {
      formatted = `${val.slice(0, 2)}/${val.slice(2, 4)}/${val.slice(4)}`;
    }
    
    setDateStr(formatted);
    notifyChange(formatted, timeStr);
  };

  const handleTimeChange = (e) => {
    const val = e.target.value;
    setTimeStr(val);
    notifyChange(dateStr, val);
  };

  return (
    <div className="flex gap-2 w-full">
      <div className="flex-1">
        <Input
          id={id ? `${id}-date` : undefined}
          value={dateStr}
          onChange={handleDateChange}
          placeholder="DD/MM/YYYY"
          maxLength={10}
          leftIcon={<Calendar size={16} />}
          error={error}
          required={required}
        />
      </div>
      <div className="w-[120px] shrink-0">
        <Input
          id={id ? `${id}-time` : undefined}
          type="time"
          value={timeStr}
          onChange={handleTimeChange}
          leftIcon={<Clock size={16} />}
          error={error}
          required={required}
        />
      </div>
    </div>
  );
}
