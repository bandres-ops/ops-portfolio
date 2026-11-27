import { useState } from 'react';
export function useScannerFeedback({ navigator, setTimeout }) {
  const [recentScans, setRecentScans] = useState([]);
  const [overlayState, setOverlayState] = useState(null);
  const showOverlay = (type, title, message, participantName = null, meta = null) => {
    setOverlayState({ type, title, message, participantName, meta });
    if (navigator.vibrate) {
      if (type === 'success') navigator.vibrate([200]);
      else navigator.vibrate([50, 50, 50]);
    }

    // Auto-close success overlays
    if (type === 'success') {
      setTimeout(() => {
        setOverlayState(null);
      }, 2000);
    }
  };
  return { recentScans, setRecentScans, overlayState, setOverlayState, showOverlay };
}
