import { useState, useEffect } from 'react';
import { get, put } from '../services/api';
import { useToast } from '../contexts/ToastContext';
import MedicalProfile from './MedicalProfile';

export default function ProfilePage() {
    const { showToast } = useToast();
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        setLoading(false);
    }, []);

    if (loading) return <div style={{ textAlign: 'center', padding: '60px' }}>Loading profile...</div>;

    return (
        <div className="container" style={{ maxWidth: '840px', margin: '32px auto 60px' }}>
            <div className="view-header" style={{ marginBottom: '24px' }}>
                <h2 className="view-title">User Profile & Health Settings</h2>
                <p className="view-subtitle">Manage your personal information and medical profile</p>
            </div>

            {/* Integrate the MedicalProfile component here */}
            <MedicalProfile />
        </div>
    );
}
