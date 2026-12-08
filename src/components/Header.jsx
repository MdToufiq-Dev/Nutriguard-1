import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useLoader } from '../contexts/LoaderContext';
import { useToast } from '../contexts/ToastContext';

export default function Header({ onGetStartedClick, heroVisible }) {
    const { triggerLoader } = useLoader();
    const navigate = useNavigate();
    const { user, logout, isAuthenticated } = useAuth();
    const [theme, setTheme] = useState('dark');

    useEffect(() => {
        const savedTheme = localStorage.getItem('nutri_theme') || 'dark';
        setTheme(savedTheme);
        document.documentElement.setAttribute('data-theme', savedTheme);
    }, []);

    const handleThemeToggle = () => {
        const nextTheme = theme === 'dark' ? 'light' : 'dark';
        setTheme(nextTheme);
        document.documentElement.setAttribute('data-theme', nextTheme);
        localStorage.setItem('nutri_theme', nextTheme);
    };

    const handleSignIn = () => {
        triggerLoader(() => navigate('/login'), 800);
    };

    const handleLogout = () => {
        triggerLoader(() => {
            logout();
            navigate('/');
        }, 800);
    };

    const handleProfile = () => {
        triggerLoader(() => navigate('/profile'), 800);
    };

    return (
        <header>
            <div className="container">
                <div className="header-content">
                    <a href="#" className="logo">
                        <div className="logo-icon">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 20h10M12 20v-8M8 12h8L12 4z"/></svg>
                        </div>
                        <span>NUTRIGUARD</span>
                    </a>
                    <div className="nav-actions">
                        <button className="theme-toggle" onClick={handleThemeToggle} aria-label="Toggle theme">
                            <div className="theme-toggle-inner" style={{ transform: theme === 'light' ? 'rotateY(180deg)' : 'rotateY(0deg)' }}>
                                {/* ... theme icons ... */}
                            </div>
                        </button>
                        {isAuthenticated ? (
                            <>
                                <button className="btn btn-outline btn-header-cta" onClick={handleProfile}>Profile</button>
                                {user?.role === 'admin' && (
                                    <button className="btn btn-outline btn-header-cta" onClick={() => navigate('/admin')}>Admin</button>
                                )}
                                <button className="btn btn-outline btn-header-cta" onClick={handleLogout}>Log Out</button>
                            </>
                        ) : (
                            <button className="btn btn-outline btn-header-cta" onClick={handleSignIn}>Sign In</button>
                        )}
                        {!isAuthenticated && (
                            <button className="btn btn-primary btn-header-cta" onClick={onGetStartedClick}>Get Started</button>
                        )}
                    </div>
                </div>
            </div>
        </header>
    );
}
