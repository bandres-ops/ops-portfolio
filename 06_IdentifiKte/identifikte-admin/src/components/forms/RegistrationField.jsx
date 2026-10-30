import { useState } from 'react';
import DOMPurify from 'dompurify';
import { UploadCloud, X, FileText, Image as ImageIcon, Eye, EyeOff, Check } from 'lucide-react';
import { validateFile } from '../../utils/fileValidation';

const getOptionLabel = (field) => (field.type === 'checkbox' ? field.label : field.placeholder || field.label);

export default function RegistrationField({
  field,
  value,
  error,
  onChange,
  disabled = false,
  readOnly = false,
  showSystemBadge = false,
  darkContext = false,
  consumedOptions = {},
  featureLocked = false,
}) {
  const [showPassword, setShowPassword] = useState(false);

  const currencyFormatter = (value, currency = 'ARS') => {
    const locales = { ARS: 'es-AR', MXN: 'es-MX', COP: 'es-CO', CLP: 'es-CL', USD: 'en-US', EUR: 'es-ES' };
    return new Intl.NumberFormat(locales[currency] || 'es-AR', {
      style: 'currency',
      currency: currency,
      maximumFractionDigits: 0
    }).format(Number(value || 0));
  };

  const isDisplay = field.type === 'heading' || field.type === 'paragraph';

  if (isDisplay) {
    const { richText } = field;
    const style = richText ? {
      fontFamily: richText.fontFamily,
      fontSize: richText.fontSize,
      color: richText.color === '#1e293b' ? 'inherit' : richText.color,
      textAlign: richText.align,
      fontWeight: richText.bold ? '700' : '400',
      fontStyle: richText.italic ? 'italic' : 'normal',
      lineHeight: '1.4',
      margin: '8px 0',
      whiteSpace: 'pre-wrap',
    } : {};

    const text = (richText && richText.text) ? richText.text : field.label;

    const cleanText = DOMPurify.sanitize((text || '').replace(/&nbsp;|\u00A0/g, ' '));
    return (
      <div className={`flex flex-col gap-2 prose prose-invert prose-sm md:prose-base max-w-none text-text-secondary ql-render [&_*]:!bg-transparent [&_ul]:list-disc [&_ul]:list-inside [&_ol]:list-decimal [&_ol]:list-inside`}>
        {field.type === 'heading' ? (
          <h3 className="text-text-primary text-xl font-bold" dangerouslySetInnerHTML={{ __html: cleanText }} />
        ) : (
          <div dangerouslySetInnerHTML={{ __html: cleanText }} />
        )}
      </div>
    );
  }

  // Handle standard input changes
  const handleInputChange = (event) => {
    if (!onChange) return;

    if (field.type === 'checkbox') {
      onChange(field.key, event.target.checked);
      return;
    }

    onChange(field.key, event.target.value);
  };

  const handleFileDrop = (e) => {
    e.preventDefault();
    if (!onChange || disabled || readOnly) return;
    const file = e.dataTransfer.files[0];
    if (file) {
      const { isValid, error } = validateFile(file, { maxSizeMB: 5 });
      if (!isValid) {
        alert(error);
        return;
      }
      onChange(field.key, file);
    }
  };

  const handleFileChange = (e) => {
    if (!onChange || disabled || readOnly) return;
    const file = e.target.files[0];
    if (file) {
      const { isValid, error } = validateFile(file, { maxSizeMB: 5 });
      if (!isValid) {
        alert(error); // RegistrationField lacks toast context directly here in all views, alert is safe fallback or we could surface it to the parent.
        e.target.value = '';
        return;
      }
      onChange(field.key, file);
    }
  };

  const clearFile = () => {
    if (onChange) onChange(field.key, null);
  };

  const inputBgClass = darkContext ? 'bg-[#0a0a0a]' : 'bg-surface-white';
  const inputBorderClass = darkContext ? 'border-[#222]' : 'border-border';
  const inputTextClass = darkContext ? 'text-white' : 'text-text-primary';

  const ariaDescribedBy = [
    field.helpText ? `help-${field.id}` : null,
    error ? `err-field-${field.id}` : null,
  ].filter(Boolean).join(' ') || undefined;

  const sharedProps = {
    className: `w-full min-h-[40px] px-3 py-2 border rounded-lg ${inputBgClass} ${inputTextClass} text-sm font-sans transition-colors focus:outline-none focus:ring-2 ${error ? 'border-semantic-error focus:ring-semantic-error' : `${inputBorderClass} focus:border-[#22B982] focus:ring-[#22B982]/20`} disabled:bg-surface-overlay disabled:text-text-secondary disabled:cursor-not-allowed`,
    disabled,
    readOnly,
    'aria-invalid': Boolean(error),
    'aria-describedby': ariaDescribedBy,
  };

  const isStringValue = typeof value === 'string' && value.length > 0;
  const isFileObject = value instanceof File;
  const isFileSelected = isStringValue || isFileObject;

  const getFilePreview = () => {
    if (!isFileSelected) return null;
    
    let fileName = '';
    let isImage = false;
    let url = '';

    if (isFileObject) {
      fileName = value.name;
      isImage = value.type.startsWith('image/');
      url = isImage ? URL.createObjectURL(value) : '';
    } else if (isStringValue) {
      fileName = value.split('/').pop() || 'archivo';
      isImage = value.match(/\.(jpeg|jpg|gif|png|webp|svg)$/i) != null;
      url = value;
    }

    return (
      <div className="flex items-center gap-3 p-3 border border-border-light rounded-xl bg-surface-white">
        {isImage ? (
          <div className="w-10 h-10 rounded-md overflow-hidden border border-border-light shrink-0">
            <img src={url} alt={fileName} className="w-full h-full object-cover" />
          </div>
        ) : (
          <div className="w-10 h-10 flex items-center justify-center bg-surface text-text-secondary rounded-md shrink-0">
            <FileText size={24} />
          </div>
        )}
        <span className="flex-1 text-sm font-medium text-text-primary truncate" title={fileName}>{fileName}</span>
        {!readOnly && !disabled && (
          <button type="button" className="flex items-center justify-center w-7 h-7 rounded-full bg-semantic-error/10 text-danger hover:bg-semantic-error/20 transition-colors shrink-0" onClick={clearFile} title="Quitar archivo">
            <X size={14} />
          </button>
        )}
      </div>
    );
  };

  return (
    <div className={`flex flex-col gap-2 ${field.type === 'checkbox' ? 'flex-row items-start' : ''}`} role={field.type === 'radio' ? 'radiogroup' : undefined} aria-labelledby={field.type === 'radio' ? `label-${field.id}` : undefined}>
      <div className="flex items-center gap-2">
        <label id={`label-${field.id}`} className={darkContext ? 'text-[10px] font-bold uppercase tracking-[.045em] text-[#D5DEDA]' : 'text-sm font-semibold text-text-primary'} htmlFor={`field-${field.id}`}>
          {field.label}
          {field.required ? <span className="text-danger ml-1" aria-hidden="true">*</span> : null}
        </label>
        {showSystemBadge && field.system ? <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase text-text-secondary bg-surface">Sistema</span> : null}
      </div>

      {field.helpText ? <p id={`help-${field.id}`} className="text-xs text-text-secondary -mt-1 mb-1">{field.helpText}</p> : null}

      {field.type === 'textarea' ? (
        <textarea
          id={`field-${field.id}`}
          rows={field.rows || 4}
          value={value ?? ''}
          placeholder={field.placeholder || ''}
          onChange={handleInputChange}
          className={`${sharedProps.className} resize-y min-h-[80px]`}
          disabled={disabled}
          readOnly={readOnly}
          aria-invalid={sharedProps['aria-invalid']}
        />
      ) : field.type === 'number' ? (
        <div>
          <input
            id={`field-${field.id}`}
            type="number"
            value={value ?? ''}
            placeholder={field.placeholder || ''}
            onChange={handleInputChange}
            {...sharedProps}
          />
          {field.price ? <small className="block text-xs text-text-secondary mt-1">({currencyFormatter(field.price)} cada uno)</small> : null}
        </div>
      ) : field.type === 'select' ? (
        <select id={`field-${field.id}`} value={value ?? ''} onChange={handleInputChange} {...sharedProps}>
          <option value="">Seleccionar...</option>
          {(field.options || []).map((option) => {
            const consumed = consumedOptions[field.key]?.[option.value] || 0;
            const remaining = option.available != null ? Math.max(0, Number(option.available)) : option.limit != null ? Math.max(0, Number(option.limit) - Number(consumed)) : null;
            const availabilityLabel = field.key === 'ticket_type' && remaining != null ? `(${remaining} disponibles)` : '';
            const isAgotado = remaining === 0;
            return (
              <option key={option.id || option.value} value={option.value} disabled={isAgotado}>
                {option.label} {option.price ? `(+${currencyFormatter(option.price)})` : ''} {availabilityLabel} {isAgotado ? '(Agotado)' : ''}
              </option>
            );
          })}
        </select>
      ) : field.type === 'radio' ? (
        <div className="flex flex-col gap-2">
          {(field.options || []).map((option) => {
            const consumed = consumedOptions[field.key]?.[option.value] || 0;
            const remaining = option.available != null ? Math.max(0, Number(option.available)) : option.limit != null ? Math.max(0, Number(option.limit) - Number(consumed)) : null;
            const availabilityLabel = field.key === 'ticket_type' && remaining != null ? `(${remaining} disponibles)` : '';
            const isAgotado = remaining === 0;
            return (
              <label key={option.id || option.value} className={`flex items-center gap-2 cursor-pointer text-sm ${isAgotado ? 'text-text-muted opacity-50' : 'text-text-primary'}`}>
                <input
                  type="radio"
                  name={field.key}
                  checked={String(value ?? '') === option.value}
                  value={option.value}
                  onChange={handleInputChange}
                  disabled={disabled || isAgotado}
                  className="m-0 cursor-pointer text-brand-primary focus:ring-brand-primary disabled:opacity-50"
                />
                <span>{option.label} {option.price ? `(+${currencyFormatter(option.price)})` : ''} {availabilityLabel} {isAgotado ? '(Agotado)' : ''}</span>
              </label>
            );
          })}
        </div>
      ) : field.type === 'checkbox' ? (
        <label className={`flex items-start gap-2 cursor-pointer text-sm -mt-1 ${field.limit != null && (consumedOptions[field.key]?.count || 0) >= field.limit ? 'text-text-muted opacity-50' : 'text-text-primary'}`}>
          <input
            id={`field-${field.id}`}
            type="checkbox"
            checked={Boolean(value)}
            onChange={handleInputChange}
            disabled={disabled || (field.limit != null && (consumedOptions[field.key]?.count || 0) >= field.limit)}
            className="mt-1 cursor-pointer text-brand-primary focus:ring-brand-primary rounded disabled:opacity-50"
          />
          <span>
            {getOptionLabel(field)} {field.price ? `(+${currencyFormatter(field.price)})` : ''} 
            {field.limit != null && (consumedOptions[field.key]?.count || 0) >= field.limit ? ' (Agotado)' : ''}
          </span>
        </label>
      ) : field.type === 'file' ? (
        featureLocked ? (
          <div className="rounded-xl border border-brand-primary/30 bg-brand-primary/5 p-4 text-sm text-text-secondary">
            <strong className="block text-text-primary">Adjuntos no disponibles</strong>
            Este campo pertenece a una función premium del evento. La configuración histórica se conserva, pero no se pueden cargar archivos actualmente.
          </div>
        ) : <div className="w-full">
          {isFileSelected ? (
            getFilePreview()
          ) : (
            <div
              className={`relative flex flex-col items-center justify-center p-6 border-2 border-dashed border-border rounded-xl bg-surface transition-colors ${!disabled ? 'hover:border-brand-primary hover:bg-brand-primary/5' : 'opacity-70'}`}
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleFileDrop}
            >
              <input
                id={`field-${field.id}`}
                type="file"
                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full disabled:cursor-not-allowed"
                accept={field.accept || 'image/*,.pdf'}
                onChange={handleFileChange}
                disabled={disabled || readOnly}
              />
              <label htmlFor={`field-${field.id}`} className="flex flex-col items-center gap-2 pointer-events-none text-center">
                <UploadCloud size={24} className="text-text-muted" />
                <span className="text-sm font-semibold text-text-primary">Haz clic para subir o arrastra un archivo</span>
                <small className="text-xs text-text-secondary">{field.accept === 'image/*,.pdf' ? 'Imágenes y PDF' : field.accept}</small>
              </label>
            </div>
          )}
        </div>
      ) : field.type === 'password' ? (
        <div className="flex flex-col gap-3 w-full">
          <div className="relative w-full">
            <input
              id={`field-${field.id}`}
              type={showPassword ? 'text' : 'password'}
              value={value ?? ''}
              placeholder={field.placeholder || ''}
              onChange={handleInputChange}
              {...sharedProps}
              className={`${sharedProps.className} pr-10`}
            />
            <button
              type="button"
              className="absolute inset-y-0 right-0 flex items-center pr-3 text-text-muted hover:text-text-secondary focus:outline-none focus:ring-2 focus:ring-[#22B982]/20 rounded-r-lg"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          <div className={`p-5 rounded-xl border mt-2 ${darkContext ? 'bg-[#0a0a0a] border-[#222]' : 'bg-surface border-border'}`}>
            <h4 className="text-[10px] font-black tracking-widest text-text-muted uppercase mb-4">REQUISITOS DE SEGURIDAD</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-3 gap-x-4">
              {[
                { label: '9+ CARACTERES', valid: (value ?? '').length >= 9 },
                { label: 'MAYÚSCULA (A)', valid: /[A-Z]/.test(value ?? '') },
                { label: 'MINÚSCULA (a)', valid: /[a-z]/.test(value ?? '') },
                { label: 'NÚMERO (1)', valid: /[0-9]/.test(value ?? '') },
                { label: 'SÍMBOLO (#)', valid: /[^A-Za-z0-9]/.test(value ?? '') },
              ].map((req, i) => (
                <div key={i} className="flex items-center gap-2">
                  <div className={`flex items-center justify-center w-4 h-4 rounded-full ${req.valid ? (darkContext ? 'bg-[#22B982]/20 text-[#22B982]' : 'bg-semantic-success/20 text-success') : 'bg-surface-elevated text-text-muted'}`}>
                    {req.valid ? <Check size={10} strokeWidth={4} /> : <X size={10} strokeWidth={4} />}
                  </div>
                  <span className={`text-xs font-bold ${req.valid ? (darkContext ? 'text-[#22B982]' : 'text-text-primary') : 'text-text-muted'}`}>
                    {req.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <input
          id={`field-${field.id}`}
          type={(field.type === 'tel' || /phone|telefono|whatsapp|celular/i.test(field.key)) ? 'tel' : field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'}
          inputMode={(field.type === 'tel' || /phone|telefono|whatsapp|celular/i.test(field.key)) ? 'tel' : (/dni|documento/i.test(field.key) || field.type === 'number') ? 'numeric' : undefined}
          value={value ?? ''}
          placeholder={field.placeholder || ''}
          min={field.min}
          max={field.max}
          step={field.step}
          onChange={handleInputChange}
          {...sharedProps}
        />
      )}

      {error && <span id={`err-field-${field.id}`} role="alert" className="text-xs font-medium text-danger mt-1">{error}</span>}
    </div>
  );
}

