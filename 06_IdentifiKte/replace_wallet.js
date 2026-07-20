const fs = require('fs');
const path = 'identifikte-attendee/src/pages/Wallet.jsx';
let content = fs.readFileSync(path, 'utf8');

content = content.replace(
  import Button from '../components/Button';,
  import Button from '../components/Button';\nimport { useToast } from '../context/ToastContext';
);

content = content.replace(
  const [transferSuccess, setTransferSuccess] = useState(false);,
  const [transferSuccess, setTransferSuccess] = useState(false);\n  const toast = useToast();
);

content = content.replace(
  lert('La ubicación no está definida para este evento.');,
  	oast.warning('La ubicación no está definida para este evento.');
);

content = content.replace(
  lert('Hubo un error al descargar la entrada.');,
  	oast.error('Hubo un error al descargar la entrada.');
);

content = content.replace(
  
avigator.clipboard.writeText(ticket.id);\n    setCopied(true);\n    setTimeout(() => setCopied(false), 2000);,
  
avigator.clipboard.writeText(ticket.id);\n    setCopied(true);\n    toast.success('Código copiado al portapapeles');\n    setTimeout(() => setCopied(false), 2000);
);

content = content.replace(
  lert(msg);,
  	oast.error(msg);
);

fs.writeFileSync(path, content, 'utf8');
console.log('Done replacing');
