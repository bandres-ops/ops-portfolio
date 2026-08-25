import React, { useState, useEffect } from 'react';
import { ExternalLink, FileText, Loader, X, AlertCircle } from 'lucide-react';
import api from '../../services/api';

export function MediaPreview({ url, alt, className = '' }) {
  const [mediaType, setMediaType] = useState('loading'); // 'loading', 'image', 'document', 'error'
  const [isOpen, setIsOpen] = useState(false);
  const [resolvedUrl, setResolvedUrl] = useState(null);

  useEffect(() => {
    if (!url) {
      setMediaType('document');
      return;
    }

    let isMounted = true;

    const determineType = async () => {
      setMediaType('loading');
      let resourceUrl = url;
      try {
        const parsed = new URL(url, window.location.origin);
        if (parsed.pathname.startsWith('/uploads/')) {
          const key = parsed.pathname.slice('/uploads/'.length);
          const response = await api.get('/api/uploads/access', { params: { key } });
          resourceUrl = response.data.data.url;
        }
        if (isMounted) setResolvedUrl(resourceUrl);
      } catch {
        if (isMounted) {
          setResolvedUrl(null);
          setMediaType('error');
        }
        return;
      }

      // Optimistic Image Rendering to support CORS issues or 404 JSON responses natively
      const img = new Image();
      img.onload = () => {
        if (isMounted) setMediaType('image');
      };
      img.onerror = () => {
        // If it fails to load as an image, it could be a document (PDF) or a 404 error page.
        // Let's do a quick HEAD request to see if it's a 404.
        fetch(resourceUrl, { method: 'HEAD' })
          .then(res => {
            if (!isMounted) return;
            if (res.status === 404 || res.status === 500) {
              setMediaType('error');
            } else {
              setMediaType('document');
            }
          })
          .catch(() => {
            if (isMounted) setMediaType('document'); // fallback
          });
      };
      img.src = resourceUrl;
    };

    determineType();

    return () => {
      isMounted = false;
    };
  }, [url]);

  if (mediaType === 'loading') {
    return (
      <div className={`flex items-center justify-center bg-background rounded-lg border border-border-subtle p-4 ${className}`}>
        <Loader className="w-5 h-5 animate-spin text-brand-primary" />
      </div>
    );
  }

  if (mediaType === 'error') {
    return (
      <div className={`flex items-center gap-2 p-3 bg-red-50 text-red-600 rounded-lg border border-red-100 ${className}`}>
        <AlertCircle size={16} />
        <span className="text-sm font-medium">El archivo ya no se encuentra disponible.</span>
      </div>
    );
  }

  if (mediaType === 'image') {
    return (
      <>
        <div 
          onClick={() => setIsOpen(true)}
          className={`block rounded-lg border border-border-subtle overflow-hidden hover:opacity-90 transition-opacity cursor-pointer ${className}`}
        >
          <img src={resolvedUrl} alt={alt || 'Media'} className="w-full h-auto object-contain max-h-48" />
        </div>

        {isOpen && (
          <div className="fixed inset-0 z-[99999] bg-black/90 backdrop-blur-sm flex flex-col items-center justify-center p-4">
            <button 
              onClick={() => setIsOpen(false)}
              className="absolute top-4 right-4 p-2 bg-black/50 hover:bg-black/80 rounded-full text-white transition-colors"
            >
              <X size={24} />
            </button>
            <div className="relative max-w-full max-h-full flex items-center justify-center">
              <img 
                src={resolvedUrl}
                alt={alt || 'Media'} 
                className="max-w-full max-h-[90vh] object-contain rounded-lg shadow-2xl" 
                onClick={(e) => e.stopPropagation()}
              />
            </div>
            <a 
              href={resolvedUrl}
              target="_blank" 
              rel="noopener noreferrer"
              className="mt-6 flex items-center gap-2 text-white/80 hover:text-white bg-white/10 px-4 py-2 rounded-full backdrop-blur-md transition-colors"
            >
              Abrir original <ExternalLink size={16} />
            </a>
          </div>
        )}
      </>
    );
  }

  return (
    <a href={resolvedUrl} target="_blank" rel="noopener noreferrer" className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-surface-elevated border border-border-subtle text-brand-primary hover:bg-surface-hover transition-colors font-medium text-sm ${className}`}>
      <FileText size={16} />
      Ver Documento
    </a>
  );
}
