import { createContext, useState, useEffect, useContext } from 'react';
import api from '../utils/api';

const AuthContext = createContext();

// The hook and provider intentionally share this context module.
// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    const userInfo = localStorage.getItem('userInfo');
    try {
      return userInfo ? JSON.parse(userInfo) : null;
    } catch {
      localStorage.removeItem('userInfo');
      return null;
    }
  });
  const [loading] = useState(false);

  useEffect(() => {
    const handleExpiredSession = () => setUser(null);
    window.addEventListener('auth:logout', handleExpiredSession);
    return () => window.removeEventListener('auth:logout', handleExpiredSession);
  }, []);

  const login = async (email, password, role) => {
    try {
      const { data } = await api.post('/auth/login', { email, password, role });
      setUser(data);
      localStorage.setItem('userInfo', JSON.stringify(data));
      return data;
    } catch (error) {
      throw error.response?.data?.message || 'Login failed';
    }
  };

  const register = async (name, email, password, role, verificationToken) => {
    try {
      const { data } = await api.post('/auth/register', { name, email, password, role, verificationToken });
      setUser(data);
      localStorage.setItem('userInfo', JSON.stringify(data));
      return data;
    } catch (error) {
      throw error.response?.data?.message || 'Registration failed';
    }
  };

  const loginWithGoogle = async (googleData) => {
    try {
      const { data } = await api.post('/auth/google', googleData);
      if (!data.requiresDoctorApplication) {
        setUser(data);
        localStorage.setItem('userInfo', JSON.stringify(data));
      }
      return data;
    } catch (error) {
      throw error.response?.data?.message || 'Google authentication failed';
    }
  };

  const submitDoctorApplication = (doctorData) => {
    setUser(doctorData);
    localStorage.setItem('userInfo', JSON.stringify(doctorData));
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem('userInfo');
  };

  const updateUser = (updates) => {
    setUser((current) => {
      const next = { ...current, ...updates };
      localStorage.setItem('userInfo', JSON.stringify(next));
      return next;
    });
  };

  return (
    <AuthContext.Provider value={{ user, login, register, loginWithGoogle, submitDoctorApplication, logout, updateUser, loading }}>
      {!loading && children}
    </AuthContext.Provider>
  );
};
