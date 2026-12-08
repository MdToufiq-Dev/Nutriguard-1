import { useState, useEffect } from 'react';
import { PROFILE_CONFIG } from '../config/profileConfig';
import { getProfile, saveProfile } from '../services/profileService';
import { get as getUser, put as putUser } from '../services/api';
import { InputField, Dropdown, Multiselect, TagInput } from './ReusableFormFields';
import { useToast } from '../contexts/ToastContext';

export default function MedicalProfile() {
    const { showToast } = useToast();
    const [formData, setFormData] = useState({});
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [errors, setErrors] = useState({});

    useEffect(() => {
        loadData();
    }, []);

    async function loadData() {
        setLoading(true);
        try {
            const [userData, medData] = await Promise.all([
                getUser('/users/me'),
                getProfile().catch(() => ({ medicalProfile: {} }))
            ]);

            setFormData({
                ...userData,
                ...(medData.medicalProfile || {})
            });
        } catch (error) {
            showToast('Failed to load profile', 'error');
        } finally {
            setLoading(false);
        }
    }

    const handleChange = (field, value) => {
        setFormData(prev => ({ ...prev, [field]: value }));
        if (errors[field]) {
            setErrors(prev => ({ ...prev, [field]: null }));
        }
    };

    const validate = () => {
        const newErrors = {};
        // Only validate Personal info section for this component
        Object.entries(PROFILE_CONFIG.personal).forEach(([field, config]) => {
            if (config.required && !formData[field]) {
                newErrors[field] = `${config.label} is required`;
            }
        });
        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!validate()) return;

        setSaving(true);
        try {
            await putUser('/users/me', {
                name: formData.name,
                country: formData.country,
                phone: formData.phone
            });
            showToast('Personal information saved!', 'success');
        } catch (error) {
            console.error('Save error:', error);
            showToast('Failed to save profile: ' + (error.message || 'Unknown error'), 'error');
        } finally {
            setSaving(false);
        }
    };

    if (loading) return <div>Loading...</div>;

    const renderField = (field, config) => {
        const value = formData[field];
        const error = errors[field];
        switch (config.type) {
            case 'number':
            case 'text':
                return <InputField key={field} id={field} label={config.label} type={config.type} value={value || ''} onChange={(e) => handleChange(field, e.target.value)} error={error} />;
            case 'dropdown':
                return <Dropdown key={field} id={field} label={config.label} value={value || ''} onChange={(e) => handleChange(field, e.target.value)} options={config.options} error={error} />;
            case 'multiselect':
                return <Multiselect key={field} label={config.label} value={value || []} onChange={(v) => handleChange(field, v)} options={config.options} error={error} />;
            case 'tags':
                return <TagInput key={field} label={config.label} value={value || []} onChange={(v) => handleChange(field, v)} placeholder={config.placeholder} error={error} />;
            default:
                return null;
        }
    };

    return (
        <div className="sandbox">
            <h2>User Profile</h2>
            <form onSubmit={handleSubmit}>
                <h3>Personal Information</h3>
                {Object.entries(PROFILE_CONFIG.personal).map(([field, config]) => renderField(field, config))}

                <button type="submit" className="btn-generate" disabled={saving}>
                    {saving ? 'Saving...' : 'Save personal info'}
                </button>
            </form>
        </div>
    );
}
