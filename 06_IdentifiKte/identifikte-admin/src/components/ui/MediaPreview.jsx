import React, { useState, useEffect } from 'react';
import { ExternalLink, FileText, Loader } from 'lucide-react';

export function MediaPreview({ url, alt, className = '' }) {
  const [mediaType, setMediaType] = useState('loading'); // 'loading', 'image', 'document'

  useEffect(() => {
    if (!url) {
      setMediaType('document');
      return;
    }

    let isMounted = true;

    const determineType = async () => {
      try {
        const response = await fetch(url, { method: 'HEAD' });
        if (response.ok) {
          const contentType = response.headers.get('content-type');
          if (contentType) {
            if (isMounted) setMediaType(contentType.startsWith('image/') ? 'image' : 'document');
            return;
          }
        }
      } catch (err) {
        // Ignoramos errores de CORS o red en el HEAD para hacer el fallback
      }

      // Fallback: Optimistic Image Rendering
      const img = new Image();
      img.onload = () => {
        if (isMounted) setMediaType('image');
      };
      img.onerror = () => {
        if (isMounted) setMediaType('document');
      };
      img.src = url;
    };

    determineType();

    return () => {
      isMounted = false;
    };
  }, [url]);

  if (mediaType === 'loading') {
    return (
      <div className={`flex items-center justify-center bg-surface-base rounded-lg border border-border-subtle p-4 ${className}`}>
        <Loader className="w-5 h-5 animate-spin text-brand-primary" />
      </div>
    );
  }

  if (mediaType === 'image') {
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" className={`block rounded-lg border border-border-subtle overflow-hidden hover:opacity-90 transition-opacity ${className}`}>
        <img src={url} alt={alt || 'Media'} className="w-full h-auto object-contain" />
      </a>
    );
  }

  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-surface-elevated border border-border-subtle text-brand-primary hover:bg-surface-hover transition-colors font-medium text-sm ${className}`}>
      <FileText size={16} />
      Ver Documento
    </a>
  );
}
