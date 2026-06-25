import { UploadCloud, X, FileText, Image as ImageIcon } from 'lucide-react';
import './registrationField.css';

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
      <div className={`registration-field registration-display-${field.type}`}>
        {field.type === 'heading' ? (
          <h3 style={style}>{text}</h3>
        ) : (
          <p style={style}>{text}</p>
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
    className: `registration-control ${error ? 'registration-control-error' : ''}`,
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
      <div className="registration-file-preview">
        {isImage ? (
          <div className="registration-file-image">
            <img src={url} alt={fileName} />
          </div>
        ) : (
          <div className="registration-file-icon">
            <FileText size={24} />
          </div>
        )}
        <span className="registration-file-name" title={fileName}>{fileName}</span>
        {!readOnly && !disabled && (
          <button type="button" className="registration-file-clear" onClick={clearFile} title="Quitar archivo">
            <X size={14} />
          </button>
        )}
      </div>
    );
  };

  return (
    <div className={`registration-field ${field.type === 'checkbox' ? 'registration-field-checkbox' : ''}`}>
      <div className="registration-field-head">
        <label className="registration-label" htmlFor={`field-${field.id}`}>
          {field.label}
          {field.required ? <span className="registration-required">*</span> : null}
        </label>
        {showSystemBadge && field.system ? <span className="registration-badge">Sistema</span> : null}
      </div>

      {field.helpText ? <p className="registration-help">{field.helpText}</p> : null}

      {field.type === 'textarea' ? (
        <textarea
          id={`field-${field.id}`}
          rows={field.rows || 4}
          value={value ?? ''}
          placeholder={field.placeholder || ''}
          onChange={handleInputChange}
          {...sharedProps}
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
          {field.price ? <small className="registration-price-hint">({currencyFormatter.format(field.price)} cada uno)</small> : null}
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
        <div className="registration-options">
          {(field.options || []).map((option) => (
            <label key={option.id || option.value} className="registration-option">
              <input
                type="radio"
                name={field.key}
                checked={String(value ?? '') === option.value}
                value={option.value}
                onChange={handleInputChange}
                disabled={disabled}
              />
              <span>{option.label} {option.price ? `(+${currencyFormatter.format(option.price)})` : ''}</span>
            </label>
          ))}
        </div>
      ) : field.type === 'checkbox' ? (
        <label className="registration-checkbox">
          <input
            id={`field-${field.id}`}
            type="checkbox"
            checked={Boolean(value)}
            onChange={handleInputChange}
            disabled={disabled}
          />
          <span>{getOptionLabel(field)} {field.price ? `(+${currencyFormatter.format(field.price)})` : ''}</span>
        </label>
      ) : field.type === 'file' ? (
        <div className="registration-file-wrapper">
          {isFileSelected ? (
            getFilePreview()
          ) : (
            <div
              className={`registration-file-dropzone ${disabled ? 'disabled' : ''}`}
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleFileDrop}
            >
              <input
                id={`field-${field.id}`}
                type="file"
                className="registration-file-input-hidden"
                accept={field.accept || 'image/*,.pdf'}
                onChange={handleFileChange}
                disabled={disabled || readOnly}
              />
              <label htmlFor={`field-${field.id}`} className="registration-file-label">
                <UploadCloud size={24} className="registration-file-icon-placeholder" />
                <span>Haz clic para subir o arrastra un archivo</span>
                <small>{field.accept === 'image/*,.pdf' ? 'Imágenes y PDF' : field.accept}</small>
              </label>
            </div>
          )}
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

      {error && <span className="registration-error">{error}</span>}
    </div>
  );
}
