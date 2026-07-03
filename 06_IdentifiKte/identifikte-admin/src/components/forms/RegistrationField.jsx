import { useState } from 'react';
import { UploadCloud, X, FileText, Image as ImageIcon, Eye, EyeOff } from 'lucide-react';

const getOptionLabel = (field) => (field.type === 'checkbox' ? field.label : field.placeholder || field.label);

export default function RegistrationField({
  field,
  value,
  error,
  onChange,
  disabled = false,
  readOnly = false,
  showSystemBadge = false,
}) {
  const [showPassword, setShowPassword] = useState(false);

  const currencyFormatter = new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits: 0,
  });

  const isDisplay = field.type === 'heading' || field.type === 'paragraph';

  // Render Display Fields (Heading / Paragraph)
  if (isDisplay) {
    const { richText } = field;
    const style = richText ? {
      fontFamily: richText.fontFamily,
      fontSize: richText.fontSize,
      color: richText.color,
      textAlign: richText.align,
      fontWeight: richText.bold ? '700' : '400',
      fontStyle: richText.italic ? 'italic' : 'normal',
      lineHeight: '1.4',
      margin: '8px 0',
      whiteSpace: 'pre-wrap',
    } : {};

    const text = (richText && richText.text) ? richText.text : field.label;

    return (
      <div className={`flex flex-col gap-2`}>
        {field.type === 'heading' ? (
          <h3 style={style} className="break-words">{text}</h3>
        ) : (
          <p style={style} className="break-words">{text}</p>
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
      onChange(field.key, file);
    }
  };

  const handleFileChange = (e) => {
    if (!onChange || disabled || readOnly) return;
    const file = e.target.files[0];
    if (file) {
      onChange(field.key, file);
    }
  };

  const clearFile = () => {
    if (onChange) onChange(field.key, null);
  };

  const sharedProps = {
    className: `w-full min-h-[40px] px-3 py-2 border rounded-lg bg-surface-white text-text-primary text-sm font-sans transition-colors focus:outline-none focus:ring-4 ${error ? 'border-semantic-error focus:ring-semantic-error/20' : 'border-border-default focus:border-brand-primary focus:ring-brand-primary/20'} disabled:bg-surface-overlay disabled:text-text-secondary disabled:cursor-not-allowed`,
    disabled,
    readOnly,
    'aria-invalid': Boolean(error),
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
          <div className="w-10 h-10 flex items-center justify-center bg-surface-overlay text-text-secondary rounded-md shrink-0">
            <FileText size={24} />
          </div>
        )}
        <span className="flex-1 text-sm font-medium text-text-primary truncate" title={fileName}>{fileName}</span>
        {!readOnly && !disabled && (
          <button type="button" className="flex items-center justify-center w-7 h-7 rounded-full bg-semantic-error/10 text-semantic-error hover:bg-semantic-error/20 transition-colors shrink-0" onClick={clearFile} title="Quitar archivo">
            <X size={14} />
          </button>
        )}
      </div>
    );
  };

  return (
    <div className={`flex flex-col gap-2 ${field.type === 'checkbox' ? 'flex-row items-start' : ''}`}>
      <div className="flex items-center gap-2">
        <label className="text-sm font-semibold text-text-primary" htmlFor={`field-${field.id}`}>
          {field.label}
          {field.required ? <span className="text-semantic-error ml-1">*</span> : null}
        </label>
        {showSystemBadge && field.system ? <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase text-text-secondary bg-surface-overlay">Sistema</span> : null}
      </div>

      {field.helpText ? <p className="text-xs text-text-secondary -mt-1 mb-1">{field.helpText}</p> : null}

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
          {field.price ? <small className="block text-xs text-text-secondary mt-1">({currencyFormatter.format(field.price)} cada uno)</small> : null}
        </div>
      ) : field.type === 'select' ? (
        <select id={`field-${field.id}`} value={value ?? ''} onChange={handleInputChange} {...sharedProps}>
          <option value="">Seleccionar...</option>
          {(field.options || []).map((option) => (
            <option key={option.id || option.value} value={option.value}>
              {option.label} {option.price ? `(+${currencyFormatter.format(option.price)})` : ''}
            </option>
          ))}
        </select>
      ) : field.type === 'radio' ? (
        <div className="flex flex-col gap-2">
          {(field.options || []).map((option) => (
            <label key={option.id || option.value} className="flex items-center gap-2 cursor-pointer text-sm text-text-primary">
              <input
                type="radio"
                name={field.key}
                checked={String(value ?? '') === option.value}
                value={option.value}
                onChange={handleInputChange}
                disabled={disabled}
                className="m-0 cursor-pointer text-brand-primary focus:ring-brand-primary"
              />
              <span>{option.label} {option.price ? `(+${currencyFormatter.format(option.price)})` : ''}</span>
            </label>
          ))}
        </div>
      ) : field.type === 'checkbox' ? (
        <label className="flex items-start gap-2 cursor-pointer text-sm text-text-primary -mt-1">
          <input
            id={`field-${field.id}`}
            type="checkbox"
            checked={Boolean(value)}
            onChange={handleInputChange}
            disabled={disabled}
            className="mt-1 cursor-pointer text-brand-primary focus:ring-brand-primary rounded"
          />
          <span>{getOptionLabel(field)} {field.price ? `(+${currencyFormatter.format(field.price)})` : ''}</span>
        </label>
      ) : field.type === 'file' ? (
        <div className="w-full">
          {isFileSelected ? (
            getFilePreview()
          ) : (
            <div
              className={`relative flex flex-col items-center justify-center p-6 border-2 border-dashed border-border-default rounded-xl bg-surface-overlay transition-colors ${!disabled ? 'hover:border-brand-primary hover:bg-brand-primary/5' : 'opacity-70'}`}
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
                <UploadCloud size={24} className="text-text-tertiary" />
                <span className="text-sm font-semibold text-text-primary">Haz clic para subir o arrastra un archivo</span>
                <small className="text-xs text-text-secondary">{field.accept === 'image/*,.pdf' ? 'Imágenes y PDF' : field.accept}</small>
              </label>
            </div>
          )}
        </div>
      ) : field.type === 'password' ? (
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
            className="absolute inset-y-0 right-0 flex items-center pr-3 text-text-tertiary hover:text-text-secondary focus:outline-none"
            onClick={() => setShowPassword(!showPassword)}
            tabIndex={-1}
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
      ) : (
        <input
          id={`field-${field.id}`}
          type={field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'}
          value={value ?? ''}
          placeholder={field.placeholder || ''}
          min={field.min}
          max={field.max}
          step={field.step}
          onChange={handleInputChange}
          {...sharedProps}
        />
      )}

      {error && <span className="text-xs font-medium text-semantic-error mt-1">{error}</span>}
    </div>
  );
}
