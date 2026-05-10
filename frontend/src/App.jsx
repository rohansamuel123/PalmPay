import React, { useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Link, useNavigate } from 'react-router-dom';
import { Hand, UserPlus, Fingerprint, ShieldCheck, AlertTriangle, Lightbulb } from 'lucide-react';
import axios from 'axios';
import WebcamCapture from './components/WebcamCapture';

const API_BASE_URL = 'http://localhost:8000';

// Reusable tip banner
const PalmTip = () => (
  <div style={{
    display: 'flex', alignItems: 'flex-start', gap: '0.8rem',
    background: 'rgba(0, 255, 204, 0.05)',
    border: '1px solid rgba(0, 255, 204, 0.2)',
    borderRadius: '12px', padding: '1rem 1.2rem', marginBottom: '1.5rem'
  }}>
    <Lightbulb size={18} color="var(--primary-color)" style={{ flexShrink: 0, marginTop: '2px' }} />
    <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
      Hold your <strong style={{ color: 'var(--text-main)' }}>open palm close to the camera</strong> so it
      <strong style={{ color: 'var(--text-main)' }}> fills the frame</strong>.
      Keep fingers slightly apart. Ensure the area is <strong style={{ color: 'var(--text-main)' }}>well-lit</strong>.
    </p>
  </div>
);

const Home = () => (
  <div className="container text-center animate-fade-in" style={{ marginTop: '4rem' }}>
    <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '2rem', filter: 'drop-shadow(0 0 20px rgba(0, 255, 204, 0.4))' }}>
      <Hand size={100} color="var(--primary-color)" />
    </div>
    <h1 style={{ fontSize: '4.5rem' }}>Palm Pay</h1>
    <p style={{ fontSize: '1.25rem', maxWidth: '600px', margin: '0 auto 3rem auto' }}>
      Fast, secure, and contactless authentication using your palm print. 
      Experience the future of biometric payments.
    </p>
    <div style={{ display: 'flex', gap: '1.5rem', justifyContent: 'center' }}>
      <Link to="/register" className="btn btn-primary" style={{ fontSize: '1.1rem', padding: '1rem 2rem' }}>
        <UserPlus size={24} /> Register Profile
      </Link>
      <Link to="/recognize" className="btn btn-secondary" style={{ fontSize: '1.1rem', padding: '1rem 2rem' }}>
        <Fingerprint size={24} /> Recognize Palm
      </Link>
    </div>
  </div>
);

const Register = () => {
  const [name, setName] = useState('');
  const [image, setImage] = useState(null);
  const [status, setStatus] = useState({ type: '', message: '' });
  const [processedImage, setProcessedImage] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const navigate = useNavigate();

  const handleCapture = (img) => {
    setImage(img);
  };

  const handleRegister = async () => {
    if (!name.trim()) {
      setStatus({ type: 'error', message: 'Please enter a profile name.' });
      return;
    }
    if (!image) {
      setStatus({ type: 'error', message: 'Please capture your palm image.' });
      return;
    }

    setIsProcessing(true);
    setStatus({ type: '', message: '' });

    try {
      const res = await axios.post(`${API_BASE_URL}/register`, {
        name,
        image
      });
      setStatus({ type: 'success', message: res.data.message || 'Profile created successfully!' });
      if (res.data.processed_image) {
        setProcessedImage(`data:image/jpeg;base64,${res.data.processed_image}`);
      }
      setTimeout(() => navigate('/'), 4000);
    } catch (error) {
      setStatus({ 
        type: 'error', 
        message: error.response?.data?.detail || 'Registration failed. Try again.' 
      });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="container animate-fade-in" style={{ maxWidth: '800px', marginTop: '2rem' }}>
      <div className="glass-panel">
        <h2 className="text-center mb-3">Register New Profile</h2>
        <p className="text-center mb-4">Create a palm signature that will be used to identify you.</p>
        <PalmTip />
        
        <div style={{ marginBottom: '2rem' }}>
          <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500 }}>Profile Name</label>
          <input 
            type="text" 
            className="input-field" 
            placeholder="e.g., John Doe" 
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={isProcessing}
          />
        </div>

        <WebcamCapture onCapture={handleCapture} isProcessing={isProcessing} />

        {status.message && (
          <div style={{ 
            marginTop: '1.5rem', 
            padding: '1rem', 
            borderRadius: '8px',
            backgroundColor: status.type === 'error' ? 'rgba(255, 75, 75, 0.1)' : 'rgba(76, 175, 80, 0.1)',
            color: status.type === 'error' ? 'var(--error-color)' : 'var(--success-color)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem'
          }}>
            {status.type === 'error' ? <AlertTriangle size={20} /> : <ShieldCheck size={20} />}
            {status.message}
          </div>
        )}

        {processedImage && (
          <div className="text-center animate-fade-in" style={{ marginTop: '2rem' }}>
            <h3 style={{ marginBottom: '1rem', color: 'var(--primary-color)', fontSize: '1.2rem', fontWeight: 600 }}>Vein Pattern Extracted</h3>
            <div className="processed-image-container" style={{ maxWidth: '300px', margin: '0 auto', aspectRatio: '4/3' }}>
              <img src={processedImage} alt="Processed Palm Vein" />
            </div>
          </div>
        )}

        <div className="text-center" style={{ marginTop: '2rem' }}>
          <button 
            className="btn btn-primary" 
            onClick={handleRegister} 
            disabled={!image || !name.trim() || isProcessing}
            style={{ width: '100%', maxWidth: '300px' }}
          >
            {isProcessing ? 'Registering...' : 'Register Profile'}
          </button>
        </div>
      </div>
    </div>
  );
};

const Recognize = () => {
  const [image, setImage] = useState(null);
  const [status, setStatus] = useState({ type: '', message: '' });
  const [processedImage, setProcessedImage] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleCapture = (img) => {
    setImage(img);
    // Auto trigger recognition when captured
    if (img) {
      handleRecognize(img);
    }
  };

  const handleRecognize = async (imgData) => {
    setIsProcessing(true);
    setStatus({ type: '', message: '' });

    try {
      const res = await axios.post(`${API_BASE_URL}/recognize`, {
        image: imgData
      });
      
      if (res.data.processed_image) {
        setProcessedImage(`data:image/jpeg;base64,${res.data.processed_image}`);
      }
      
      if (res.data.match) {
        setStatus({ 
          type: 'success', 
          message: `Match Found! Welcome, ${res.data.name}. (Score: ${res.data.score})` 
        });
      } else {
        setStatus({ 
          type: 'error', 
          message: `No match found. (Highest score: ${res.data.highest_score})` 
        });
      }
    } catch (error) {
      setStatus({ 
        type: 'error', 
        message: error.response?.data?.detail || 'Recognition failed. Try again.' 
      });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="container animate-fade-in" style={{ maxWidth: '800px', marginTop: '2rem' }}>
      <div className="glass-panel">
        <h2 className="text-center mb-3">Recognize Palm</h2>
        <p className="text-center mb-4">Hold your palm to authenticate. Works at any orientation.</p>
        <PalmTip />

        <WebcamCapture onCapture={handleCapture} isProcessing={isProcessing} />

        {status.message && (
          <div style={{ 
            marginTop: '1.5rem', 
            padding: '1rem', 
            borderRadius: '8px',
            backgroundColor: status.type === 'error' ? 'rgba(255, 75, 75, 0.1)' : 'rgba(76, 175, 80, 0.1)',
            color: status.type === 'error' ? 'var(--error-color)' : 'var(--success-color)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            justifyContent: 'center',
            fontSize: '1.1rem',
            fontWeight: 600
          }}>
            {status.type === 'error' ? <AlertTriangle size={24} /> : <ShieldCheck size={24} />}
            {status.message}
          </div>
        )}

        {processedImage && (
          <div className="text-center animate-fade-in" style={{ marginTop: '2rem' }}>
            <h3 style={{ marginBottom: '1rem', color: 'var(--primary-color)', fontSize: '1.2rem', fontWeight: 600 }}>Vein Pattern Analyzed</h3>
            <div className="processed-image-container" style={{ maxWidth: '300px', margin: '0 auto', aspectRatio: '4/3' }}>
              <img src={processedImage} alt="Processed Palm Vein" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const App = () => {
  return (
    <Router>
      <nav className="navbar">
        <Link to="/" className="navbar-brand">
          <Hand size={28} /> Palm Pay
        </Link>
        <div className="navbar-nav">
          <Link to="/register" className="nav-link">Register</Link>
          <Link to="/recognize" className="nav-link">Recognize</Link>
        </div>
      </nav>

      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/register" element={<Register />} />
        <Route path="/recognize" element={<Recognize />} />
      </Routes>
    </Router>
  );
};

export default App;
