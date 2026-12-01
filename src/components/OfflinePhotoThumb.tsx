import React, { useState, useEffect } from 'react';
import { api } from '../services/api.js';
import { syncEngine } from '../offline/sync-engine.js';

interface OfflinePhotoThumbProps {
  fileId: string;
  alt: string;
  style?: React.CSSProperties;
}

export const OfflinePhotoThumb: React.FC<OfflinePhotoThumbProps> = ({ fileId, alt, style }) => {
  const [src, setSrc] = useState<string>(api.getStreamUrl(fileId));

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;

    syncEngine.getOfflineFileBlobUrl(fileId).then(url => {
      if (active && url) {
        objectUrl = url;
        setSrc(url);
      } else if (url) {
        URL.revokeObjectURL(url);
      }
    });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [fileId]);

  return <img src={src} alt={alt} style={style} loading="lazy" />;
};
