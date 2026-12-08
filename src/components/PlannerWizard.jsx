import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PROFILE_CONFIG } from '../config/profileConfig';
import { InputField, Dropdown, Multiselect, TagInput } from './ReusableFormFields';
import '../styles/global.css';

export default function PlannerWizard() {
  const [level, setLevel] = useState(1);
  const [formData, setFormData] = useState({});
  const navigate = useNavigate();

  const handleNext = () => {
    if (level < 3) setLevel(level + 1);
    else navigate('/dashboard');
  };

  const handleBack = () => {
    if (level > 1) setLevel(level - 1);
  };

  const renderField = (field, config) => {
    const value = formData[field];
    switch (config.type) {
      case 'number':
      case 'text':
        return <InputField key={field} id={field} label={config.label} type={config.type} value={value || ''} onChange={(e) => setFormData({...formData, [field]: e.target.value})} />;
      case 'dropdown':
        return <Dropdown key={field} id={field} label={config.label} value={value || ''} onChange={(e) => setFormData({...formData, [field]: e.target.value})} options={config.options} />;
      case 'multiselect':
        return <Multiselect key={field} label={config.label} value={value || []} onChange={(v) => setFormData({...formData, [field]: v})} options={config.options} />;
      case 'tags':
        return <TagInput key={field} label={config.label} value={value || []} onChange={(v) => setFormData({...formData, [field]: v})} placeholder={config.placeholder} />;
      default: return null;
    }
  };

  return (
    <div className="container" style={{ paddingTop: '40px' }}>
      <div className="sandbox">
        <h2 style={{ textAlign: 'center' }}>Meal Planner Setup - Level {level}/3</h2>

        {level === 1 && (
          <div className="level-section">
            <h3>1. Your Profile</h3>
            {Object.entries(PROFILE_CONFIG.personal).map(([field, config]) => renderField(field, config))}
            {Object.entries(PROFILE_CONFIG.biometrics).map(([field, config]) => renderField(field, config))}
          </div>
        )}

        {level === 2 && (
          <div className="level-section">
            <h3>2. Plan Length</h3>
            <label>Select Duration (days):</label>
            <input
              type="number"
              value={formData.planLength || 7}
              onChange={(e) => setFormData({...formData, planLength: e.target.value})}
              style={{ width: '100%', padding: '10px', marginTop: '10px' }}
            />
          </div>
        )}

        {level === 3 && (
          <div className="level-section">
            <h3>3. Your Region</h3>
            <label>Select Region:</label>
            <select
              value={formData.region || 'north_indian'}
              onChange={(e) => setFormData({...formData, region: e.target.value})}
              style={{ width: '100%', padding: '10px', marginTop: '10px' }}
            >
              {PROFILE_CONFIG.dietary.cuisine.options.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
            </select>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '30px' }}>
          <button onClick={handleBack} disabled={level === 1} className="btn btn-outline">Back</button>
          <button onClick={handleNext} className="btn btn-primary">{level === 3 ? 'Finish' : 'Next'}</button>
        </div>
      </div>
    </div>
  );
}
