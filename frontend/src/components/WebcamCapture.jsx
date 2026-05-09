import React, { useRef, useState, useCallback } from 'react';
import Webcam from 'react-webcam';
import { Camera, RefreshCw } from 'lucide-react';

const WebcamCapture = ({ onCapture, isProcessing }) => {
  const webcamRef = useRef(null);
  const [imgSrc, setImgSrc] = useState(null);

  const capture = useCallback(() => {
    const imageSrc = webcamRef.current.getScreenshot();
    setImgSrc(imageSrc);
    if (onCapture) {
      onCapture(imageSrc);
    }
  }, [webcamRef, onCapture]);

  const retake = () => {
    setImgSrc(null);
    if (onCapture) {
      onCapture(null);
    }
  };

  return (
    <div className="webcam-container" style={{ width: '100%', maxWidth: '500px', margin: '0 auto' }}>
      <div style={{ 
        position: 'relative', 
        borderRadius: '24px', 
        overflow: 'hidden', 
        border: isProcessing ? '2px solid var(--primary-color)' : '2px solid rgba(255, 255, 255, 0.1)',
        boxShadow: isProcessing ? '0 0 30px var(--primary-color-dim)' : '0 10px 30px rgba(0,0,0,0.5)',
        marginBottom: '1.5rem', 
        aspectRatio: '4/3', 
        backgroundColor: '#000',
        transition: 'all 0.3s ease'
      }}>
        {imgSrc ? (
          <img src={imgSrc} alt="captured" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        ) : (
          <Webcam
            audio={false}
            ref={webcamRef}
            screenshotFormat="image/jpeg"
            width="100%"
            height="100%"
            videoConstraints={{ facingMode: 'user' }}
            style={{ display: 'block', objectFit: 'cover' }}
          />
        )}
        
        {/* Scan line animation overlay when active */}
        {!imgSrc && isProcessing && (
          <div style={{
            position: 'absolute',
            top: '-20%',
            left: 0,
            width: '100%',
            height: '20%',
            background: 'linear-gradient(to bottom, transparent, var(--primary-color-dim))',
            animation: 'scan 2s infinite linear'
          }}>
            <div style={{
              position: 'absolute',
              bottom: 0,
              width: '100%',
              height: '3px',
              background: 'var(--primary-color)',
              boxShadow: '0 0 15px var(--primary-color), 0 0 5px #fff'
            }} />
          </div>
        )}
      </div>

      <div className="text-center">
        {imgSrc ? (
          <button onClick={retake} disabled={isProcessing} className="btn btn-secondary">
            <RefreshCw size={20} /> Retake
          </button>
        ) : (
          <button onClick={capture} disabled={isProcessing} className={`btn btn-primary ${isProcessing ? 'pulse-animation' : ''}`}>
            <Camera size={20} /> {isProcessing ? 'Processing...' : 'Capture Palm'}
          </button>
        )}
      </div>

      <style>{`
        @keyframes scan {
          0% { top: -20%; }
          100% { top: 100%; }
        }
      `}</style>
    </div>
  );
};

export default WebcamCapture;
