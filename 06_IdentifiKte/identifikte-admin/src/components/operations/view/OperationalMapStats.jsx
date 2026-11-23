import { StatStrip } from '../../ui/StatStrip';
import { Users } from 'lucide-react';
import { MapPin } from 'lucide-react';
import { Flag } from 'lucide-react';
import { formatTime } from '../../../utils/mapUtils';
import { Clock3 } from 'lucide-react';
export default function OperationalMapStats({ embedded, activeCount, onlineCount, checkpoints, lastUpdate }) {
  return (
    !embedded && (
      <StatStrip
        className="mb-8"
        items={[
          { label: 'Staff Activos', value: activeCount, icon: Users, color: 'default' },
          { label: 'Ubicación reciente', value: onlineCount, icon: MapPin, color: 'success' },
          { label: 'Puntos de control', value: checkpoints.length, icon: Flag, color: 'warning' },
          { label: 'Última actualización', value: formatTime(lastUpdate), icon: Clock3, color: 'metric' },
        ]}
      />
    )
  );
}
