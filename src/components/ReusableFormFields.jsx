import React from 'react';

const inputStyle = {
    width: '100%',
    padding: '12px 14px',
    borderRadius: '10px',
    border: '1px solid var(--border)',
    background: 'var(--surface)',
    color: 'var(--text-primary)',
    font: 'inherit',
};

export const InputField = ({ label, value, onChange, error, ...props }) => (
    <div className="form-group">
        <label htmlFor={props.id}>{label}</label>
        <input {...props} value={value} onChange={onChange} style={inputStyle} aria-invalid={!!error} />
        {error && <span className="error-text" style={{ color: 'var(--error)', fontSize: '12px' }}>{error}</span>}
    </div>
);

export const Dropdown = ({ label, value, onChange, options, error, ...props }) => (
    <div className="form-group">
        <label htmlFor={props.id}>{label}</label>
        <select {...props} value={value} onChange={onChange} style={{ ...inputStyle, appearance: 'auto' }}>
            <option value="">Select...</option>
            {options.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
        </select>
        {error && <span className="error-text" style={{ color: 'var(--error)', fontSize: '12px' }}>{error}</span>}
    </div>
);

export const Multiselect = ({ label, value = [], onChange, options, error }) => {
    const handleToggle = (optionValue, isExclusive) => {
        let newValue;
        if (isExclusive) {
            newValue = [optionValue];
        } else {
            const current = value.filter(v => v !== 'none');
            if (current.includes(optionValue)) {
                newValue = current.filter(v => v !== optionValue);
            } else {
                newValue = [...current, optionValue];
            }
        }
        onChange(newValue.length === 0 ? [] : newValue);
    };

    return (
        <div className="form-group">
            <label>{label}</label>
            <div style={{ display: 'grid', gap: '8px' }}>
                {options.map(opt => (
                    <label key={opt.value} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <input
                            type="checkbox"
                            checked={value.includes(opt.value)}
                            onChange={() => handleToggle(opt.value, opt.exclusive)}
                        />
                        {opt.label}
                    </label>
                ))}
            </div>
            {error && <span className="error-text" style={{ color: 'var(--error)', fontSize: '12px' }}>{error}</span>}
        </div>
    );
};

export const TagInput = ({ label, value = [], onChange, placeholder, error }) => {
    const [inputValue, setInputValue] = React.useState('');

    const handleKeyDown = (e) => {
        if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            const tag = inputValue.trim();
            if (tag && !value.includes(tag)) {
                onChange([...value, tag]);
            }
            setInputValue('');
        }
    };

    const removeTag = (tagToRemove) => {
        onChange(value.filter(tag => tag !== tagToRemove));
    };

    return (
        <div className="form-group">
            <label>{label}</label>
            <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value.replace(',', ''))}
                onKeyDown={handleKeyDown}
                placeholder={placeholder}
                style={inputStyle}
            />
            <small>Separate items with commas</small>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
                {value.map(tag => (
                    <span key={tag} style={{ background: 'var(--surface-hover)', padding: '4px 8px', borderRadius: '4px' }}>
                        {tag} <button type="button" onClick={() => removeTag(tag)} style={{ border: 'none', background: 'none', cursor: 'pointer' }}>×</button>
                    </span>
                ))}
            </div>
            {error && <span className="error-text" style={{ color: 'var(--error)', fontSize: '12px' }}>{error}</span>}
        </div>
    );
};
