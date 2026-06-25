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
  const handleInputChange = (event) => {
    if (!onChange) return;

    if (field.type === 'checkbox') {
      onChange(field.key, event.target.checked);
      return;
    }

    onChange(field.key, event.target.value);
  };

  const sharedProps = {
    className: `registration-control ${error ? 'registration-control-error' : ''}`,
    disabled,
    readOnly,
    'aria-invalid': Boolean(error),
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
      ) : field.type === 'select' ? (
        <select id={`field-${field.id}`} value={value ?? ''} onChange={handleInputChange} {...sharedProps}>
          <option value="">Seleccionar...</option>
          {(field.options || []).map((option) => (
            <option key={option.id || option.value} value={option.value}>
              {option.label}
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
              <span>{option.label}</span>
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
          <span>{getOptionLabel(field)}</span>
        </label>
      ) : field.type === 'file' ? (
        <div className="registration-file-input">
          <input
            id={`field-${field.id}`}
            type="file"
            onChange={(e) => {
              if (onChange) {
                onChange(field.key, e.target.files[0]);
              }
            }}
            disabled={disabled}
            {...sharedProps}
          />
          {value && typeof value === 'string' && (
            <p className="registration-help" style={{ marginTop: '0.5rem' }}>
              Archivo actual: <a href={`${import.meta.env.VITE_API_URL}${value}`} target="_blank" rel="noreferrer">Ver archivo</a>
            </p>
          )}
        </div>
      ) : (
        <input
          id={`field-${field.id}`}
          type={field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'}
          value={value ?? ''}
          placeholder={field.placeholder || ''}
          onChange={handleInputChange}
          {...sharedProps}
        />
      )}

      {error ? <small className="registration-error">{error}</small> : null}
    </div>
  );
}
