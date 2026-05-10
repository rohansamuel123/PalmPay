import React, { useRef, useState, useCallback } from 'react';
import Webcam from 'react-webcam';
import { Camera, RefreshCw, Upload, AlertTriangle } from 'lucide-react';

// SVG framing guide overlay
const PalmGuideOverlay = () => (
  <div style={{
    position: 'absolute', inset: 0,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    pointerEvents: 'none', zIndex: 10,
  }}>
    {/* Corner brackets */}
    {[
      { top: 8,    left: 8,    borderTop: true,  borderLeft: true  },
      { top: 8,    right: 8,   borderTop: true,  borderRight: true },
      { bottom: 8, left: 8,    borderBottom: true, borderLeft: true },
      { bottom: 8, right: 8,   borderBottom: true, borderRight: true },
    ].map((pos, i) => (
      <div key={i} style={{
        position: 'absolute', ...pos, width: 36, height: 36,
        borderTop:    pos.borderTop    ? '3px solid rgba(0,255,204,0.8)' : 'none',
        borderLeft:   pos.borderLeft   ? '3px solid rgba(0,255,204,0.8)' : 'none',
        borderRight:  pos.borderRight  ? '3px solid rgba(0,255,204,0.8)' : 'none',
        borderBottom: pos.borderBottom ? '3px solid rgba(0,255,204,0.8)' : 'none',
        borderRadius: pos.borderTop && pos.borderLeft   ? '6px 0 0 0'   :
                      pos.borderTop && pos.borderRight  ? '0 6px 0 0'   :
                      pos.borderBottom && pos.borderLeft ? '0 0 0 6px'  : '0 0 6px 0',
      }} />
    ))}

    {/* Palm silhouette */}
    <svg viewBox="0 0 200 240" width="55%" height="55%"
      style={{ opacity: 0.18, filter: 'drop-shadow(0 0 6px rgba(0,255,204,0.9))' }}
      fill="none" stroke="rgba(0,255,204,1)" strokeWidth="3" strokeLinejoin="round">
      <path d="M30 140 Q10 120 18 95 Q26 72 44 80 Q54 85 56 105" />
      <path d="M56 105 Q54 70 62 45 Q70 22 82 25 Q94 28 92 58 Q90 80 88 105" />
      <path d="M88 105 Q88 65 96 38 Q104 12 116 14 Q128 16 126 48 Q124 75 122 105" />
      <path d="M122 105 Q124 70 132 48 Q140 28 152 30 Q163 32 160 62 Q157 85 154 105" />
      <path d="M154 105 Q158 78 165 60 Q172 44 181 48 Q190 52 186 75 Q183 92 176 110" />
      <path d="M56 105 Q44 130 42 155 Q40 178 55 195 Q80 215 100 216 Q130 215 148 200 Q165 182 162 155 Q160 130 176 110 L154 105 L122 105 L88 105 Z" />
    </svg>

    <div style={{
      position: 'absolute', bottom: '12%', left: 0, right: 0, textAlign: 'center',
      color: 'rgba(0,255,204,0.75)', fontSize: '0.75rem', fontWeight: 600,
      letterSpacing: '0.08em', textTransform: 'uppercase',
      textShadow: '0 0 8px rgba(0,255,204,0.6)',
    }}>
      Fill frame with your palm
    </div>
  </div>
);

const WebcamCapture = ({ onCapture, isProcessing }) => {
  const webcamRef   = useRef(null);
  const fileInputRef = useRef(null);
  const [imgSrc, setImgSrc]         = useState(null);
  const [camError, setCamError]     = useState(false);
  const [captureErr, setCaptureErr] = useState('');
  const [mode, setMode]             = useState('webcam'); // 'webcam' | 'upload'

  // ── Webcam capture ──────────────────────────────────────────────
  const capture = useCallback(() => {
    setCaptureErr('');
    if (!webcamRef.current) { setCaptureErr('Camera not ready.'); return; }
    const imageSrc = webcamRef.current.getScreenshot();
    if (!imageSrc) {
      setCaptureErr('Could not capture — try using the Upload option below.');
      return;
    }
    setImgSrc(imageSrc);
    if (onCapture) onCapture(imageSrc);
  }, [onCapture]);

  // ── File upload ─────────────────────────────────────────────────
  const handleFileChange = (e) => {
    setCaptureErr('');
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target.result;
      setImgSrc(dataUrl);
      if (onCapture) onCapture(dataUrl);
    };
    reader.readAsDataURL(file);
  };

  const retake = () => {
    setImgSrc(null);
    setCaptureErr('');
    if (onCapture) onCapture(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const frameStyle = {
    position: 'relative', borderRadius: '24px', overflow: 'hidden',
    border: isProcessing
      ? '2px solid var(--primary-color)'
      : '2px solid rgba(255, 255, 255, 0.1)',
    boxShadow: isProcessing
      ? '0 0 30px var(--primary-color-dim)'
      : '0 10px 30px rgba(0,0,0,0.5)',
    marginBottom: '1rem', aspectRatio: '4/3',
    backgroundColor: '#000', transition: 'all 0.3s ease',
  };

  return (
    <div className="webcam-container" style={{ width: '100%', maxWidth: '500px', margin: '0 auto' }}>

      {/* Mode toggle */}
      {!imgSrc && (
        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.75rem', justifyContent: 'center' }}>
          {['webcam', 'upload'].map(m => (
            <button key={m} onClick={() => { setMode(m); setCaptureErr(''); }}
              style={{
                padding: '0.35rem 1rem', borderRadius: '20px', fontSize: '0.8rem',
                fontWeight: 600, cursor: 'pointer', border: 'none',
                background: mode === m ? 'var(--primary-color)' : 'rgba(255,255,255,0.08)',
                color: mode === m ? '#000' : 'var(--text-muted)',
                transition: 'all 0.2s',
              }}>
              {m === 'webcam' ? '📷 Webcam' : '🖼️ Upload Image'}
            </button>
          ))}
        </div>
      )}

      {/* ── WEBCAM MODE ── */}
      {mode === 'webcam' && (
        <div style={frameStyle}>
          {imgSrc ? (
            <img src={imgSrc} alt="captured"
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          ) : camError ? (
            /* Camera error fallback message */
            <div style={{
              width: '100%', height: '100%', display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center', gap: '0.75rem',
              color: 'var(--text-muted)', padding: '1rem', textAlign: 'center',
            }}>
              <AlertTriangle size={36} color="var(--error-color)" />
              <p style={{ margin: 0, fontSize: '0.9rem' }}>Camera not accessible.<br />Switch to <strong>Upload Image</strong> mode above.</p>
            </div>
          ) : (
            <>
              <Webcam
                audio={false}
                ref={webcamRef}
                screenshotFormat="image/jpeg"
                width="100%" height="100%"
                videoConstraints={{ width: 640, height: 480 }}
                onUserMediaError={() => setCamError(true)}
                style={{ display: 'block', objectFit: 'cover' }}
              />
              <PalmGuideOverlay />
            </>
          )}

          {/* Scan line when processing */}
          {!imgSrc && isProcessing && (
            <div style={{
              position: 'absolute', top: '-20%', left: 0, width: '100%', height: '20%',
              background: 'linear-gradient(to bottom, transparent, var(--primary-color-dim))',
              animation: 'scan 2s infinite linear', zIndex: 20,
            }}>
              <div style={{
                position: 'absolute', bottom: 0, width: '100%', height: '3px',
                background: 'var(--primary-color)',
                boxShadow: '0 0 15px var(--primary-color), 0 0 5px #fff',
              }} />
            </div>
          )}
        </div>
      )}

      {/* ── UPLOAD MODE ── */}
      {mode === 'upload' && (
        <div style={frameStyle}>
          {imgSrc ? (
            <img src={imgSrc} alt="uploaded palm"
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          ) : (
            <label style={{
              width: '100%', height: '100%', display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center', cursor: 'pointer', gap: '0.75rem',
              color: 'var(--text-muted)',
            }}>
              <Upload size={40} color="var(--primary-color)" />
              <span style={{ fontSize: '0.9rem' }}>Click to select a palm image</span>
              <span style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.3)' }}>JPG / PNG / WEBP</span>
              <input ref={fileInputRef} type="file" accept="image/*"
                style={{ display: 'none' }} onChange={handleFileChange} />
            </label>
          )}
        </div>
      )}

      {/* Error hint */}
      {captureErr && (
        <div style={{
          display: 'flex', alignItems: 'center', gap: '0.5rem',
          color: 'var(--error-color)', fontSize: '0.85rem',
          marginBottom: '0.75rem', justifyContent: 'center',
        }}>
          <AlertTriangle size={16} /> {captureErr}
        </div>
      )}

      {/* Action buttons */}
      <div className="text-center">
        {imgSrc ? (
          <button onClick={retake} disabled={isProcessing} className="btn btn-secondary">
            <RefreshCw size={20} /> Retake
          </button>
        ) : mode === 'webcam' && !camError ? (
          <button onClick={capture} disabled={isProcessing || camError}
            className={`btn btn-primary ${isProcessing ? 'pulse-animation' : ''}`}>
            <Camera size={20} /> {isProcessing ? 'Processing...' : 'Capture Palm'}
          </button>
        ) : null}
      </div>

      <style>{`
        @keyframes scan { 0% { top: -20%; } 100% { top: 100%; } }
      `}</style>
    </div>
  );
};

export default WebcamCapture;
