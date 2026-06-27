import React, { useState, useEffect, useCallback } from 'react';

// Core Flow for Staff Validation
// States: idle -> scanning -> processing -> success/error -> scanning (auto recovery)
export const ScannerStateMachine = ({ 
  onValidateQR,
  children 
}) => {
  const [state, setState] = useState('scanning'); // scanning | processing | success | error
  const [lastResult, setLastResult] = useState(null);

  // Triggered directly by the raw camera stream parser
  const handleQrDetect = useCallback(async (rawQrString) => {
    if (state !== 'scanning') return; // Prevent double trigger while resolving
    
    // Immediate optimistic state change & haptic feedback for detection
    setState('processing');
    if (navigator.vibrate) navigator.vibrate(50);

    try {
      // Background validation
      const result = await onValidateQR(rawQrString);
      setLastResult(result);
      setState('success');
      
      // Haptic confirmation (Success = sequence)
      if (navigator.vibrate) navigator.vibrate([100, 50, 100]);
    } catch (err) {
      setLastResult({ message: err.message || "Invalid QR", type: err.type });
      setState('error');
      
      // Error haptics (Error = heavy sequence)
      if (navigator.vibrate) navigator.vibrate([50, 100, 50, 100, 50]);
    }
  }, [state, onValidateQR]);

  // Auto-recovery: Return to scanning immediately after success/error without blocking
  // Rule: Cero bloqueos prolongados.
  useEffect(() => {
    if (state === 'success' || state === 'error') {
      const timer = setTimeout(() => {
        setState('scanning');
        setLastResult(null);
      }, state === 'success' ? 1200 : 2500); // Errors are visible slightly longer
      
      return () => clearTimeout(timer);
    }
  }, [state]);

  // Pass current state down to UI Shell wrappers
  return children({ state, lastResult, handleQrDetect });
};
