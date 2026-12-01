import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Play,
  Pause,
  RotateCw,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Volume2,
  VolumeX,
  FastForward,
  SkipBack,
  SkipForward,
  Download,
  FileText,
  Printer,
  ChevronLeft,
  ChevronRight,
  Info
} from 'lucide-react';
import { FileItem, api } from '../services/api.js';
import { localDb } from '../database/dexie.db.js';
import { syncEngine } from '../offline/sync-engine.js';

interface MediaPlayerModalProps {
  file: FileItem | null;
  playlist?: FileItem[];
  onClose: () => void;
  onSelectFile?: (file: FileItem) => void;
}

export const MediaPlayerModal: React.FC<MediaPlayerModalProps> = ({
  file,
  playlist = [],
  onClose,
  onSelectFile
}) => {
  if (!file) return null;

  // State
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [showInfo, setShowInfo] = useState(false);
  const [pdfNotes, setPdfNotes] = useState<string>('');
  const [pdfPage, setPdfPage] = useState<number>(1);
  const [previewContent, setPreviewContent] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);

  const [fileUrl, setFileUrl] = useState<string>(api.getStreamUrl(file.id));

  // Resolve offline blob URL if cached, otherwise use authenticated stream URL
  useEffect(() => {
    let revokedUrl: string | null = null;
    let active = true;

    async function resolveSource() {
      const offlineUrl = await syncEngine.getOfflineFileBlobUrl(file!.id);
      if (active) {
        if (offlineUrl) {
          revokedUrl = offlineUrl;
          setFileUrl(offlineUrl);
        } else if (file!.category === 'pdf' || file!.category === 'photos') {
          try {
            const res = await fetch(api.getStreamUrl(file!.id), {
              headers: { Authorization: `Bearer ${api.getToken() || ''}` }
            });
            if (res.ok) {
              const rawBlob = await res.blob();
              const typedBlob = file!.category === 'pdf'
                ? new Blob([rawBlob], { type: 'application/pdf' })
                : rawBlob;
              const objUrl = URL.createObjectURL(typedBlob);
              if (active) {
                revokedUrl = objUrl;
                setFileUrl(objUrl);
              } else {
                URL.revokeObjectURL(objUrl);
              }
              return;
            }
          } catch {
            // Fall back to authenticated stream URL
          }
          if (active) setFileUrl(api.getStreamUrl(file!.id));
        } else {
          setFileUrl(api.getStreamUrl(file!.id));
        }
      } else if (offlineUrl) {
        URL.revokeObjectURL(offlineUrl);
      }
    }
    resolveSource();

    async function loadProgress() {
      const prog = await localDb.playbackProgress.get(file!.id);
      if (prog && videoRef.current) {
        videoRef.current.currentTime = prog.position_seconds;
      }
      if (prog && audioRef.current) {
        audioRef.current.currentTime = prog.position_seconds;
      }
    }
    loadProgress();

    // Reset zoom and rotation on file change
    setZoom(1);
    setRotation(0);
    setPreviewContent(null);

    // If text or CSV document, fetch text preview (offline blob first, then network)
    if (['txt', 'csv', 'md', 'json', 'js', 'ts', 'html'].includes(file.extension.replace('.', '').toLowerCase())) {
      localDb.fileBlobs.get(file.id).then(async cached => {
        if (cached && cached.blob) {
          const txt = await cached.blob.text();
          if (active) setPreviewContent(txt.slice(0, 100000));
        } else {
          fetch(api.getDownloadUrl(file.id), { headers: { Authorization: `Bearer ${api.getToken() || ''}` } })
            .then(res => res.text())
            .then(txt => { if (active) setPreviewContent(txt.slice(0, 100000)); })
            .catch(() => { if (active) setPreviewContent('Preview unavailable'); });
        }
      });
    }

    return () => {
      active = false;
      if (revokedUrl) URL.revokeObjectURL(revokedUrl);
    };
  }, [file]);

  // Save playback progress on unload / pause
  const handleTimeUpdate = () => {
    const media = videoRef.current || audioRef.current;
    if (media) {
      setCurrentTime(media.currentTime);
      setDuration(media.duration || 0);

      // Save every 5 seconds
      if (Math.floor(media.currentTime) % 5 === 0) {
        localDb.playbackProgress.put({
          file_id: file.id,
          position_seconds: media.currentTime,
          duration_seconds: media.duration || 0,
          last_played_at: new Date().toISOString()
        });
      }
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setCurrentTime(val);
    if (videoRef.current) videoRef.current.currentTime = val;
    if (audioRef.current) audioRef.current.currentTime = val;
  };

  const togglePlay = () => {
    const media = videoRef.current || audioRef.current;
    if (media) {
      if (isPlaying) {
        media.pause();
      } else {
        media.play();
      }
      setIsPlaying(!isPlaying);
    }
  };

  const cycleSpeed = () => {
    const speeds = [0.75, 1, 1.25, 1.5, 2];
    const nextIdx = (speeds.indexOf(playbackSpeed) + 1) % speeds.length;
    const nextSpeed = speeds[nextIdx];
    setPlaybackSpeed(nextSpeed);
    if (videoRef.current) videoRef.current.playbackRate = nextSpeed;
    if (audioRef.current) audioRef.current.playbackRate = nextSpeed;
  };

  const toggleMute = () => {
    const media = videoRef.current || audioRef.current;
    if (media) {
      media.muted = !isMuted;
      setIsMuted(!isMuted);
    }
  };

  // Next / Previous Navigation
  const currentIndex = playlist.findIndex(p => p.id === file.id);
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex >= 0 && currentIndex < playlist.length - 1;

  const handlePrev = () => {
    if (hasPrev && onSelectFile) {
      onSelectFile(playlist[currentIndex - 1]);
    }
  };

  const handleNext = () => {
    if (hasNext && onSelectFile) {
      onSelectFile(playlist[currentIndex + 1]);
    }
  };

  // Format seconds to mm:ss
  const formatTime = (secs: number) => {
    if (isNaN(secs)) return '0:00';
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-md" style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 1000, background: 'rgba(0,0,0,0.88)', backdropFilter: 'blur(8px)', display: 'flex', flexDirection: 'column' }}>
      {/* Top Header Bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 24px', borderBottom: '1px solid rgba(255,255,255,0.1)', background: 'rgba(15,23,42,0.85)', width: '100%', boxSizing: 'border-box' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <FileText size={20} color="#3B82F6" />
          <div>
            <div style={{ fontWeight: 600, fontSize: '15px', color: '#FFF' }}>{file.name}</div>
            <div style={{ fontSize: '12px', color: '#94A3B8' }}>{(file.size_bytes / (1024 * 1024)).toFixed(2)} MB • {file.category.toUpperCase()}</div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {file.category === 'photos' && (
            <>
              <button className="btn btn-ghost" onClick={() => setZoom(z => Math.max(0.5, z - 0.25))} title="Zoom Out"><ZoomOut size={18} /></button>
              <button className="btn btn-ghost" onClick={() => setZoom(z => Math.min(3, z + 0.25))} title="Zoom In"><ZoomIn size={18} /></button>
              <button className="btn btn-ghost" onClick={() => setRotation(r => (r + 90) % 360)} title="Rotate"><RotateCw size={18} /></button>
            </>
          )}

          {file.category === 'pdf' && (
            <button className="btn btn-ghost" onClick={() => window.print()} title="Print"><Printer size={18} /></button>
          )}

          <a href={api.getDownloadUrl(file.id)} download={file.name} className="btn btn-ghost" title="Download Original">
            <Download size={18} />
          </a>

          <button className="btn btn-ghost" onClick={() => setShowInfo(!showInfo)} title="File Info">
            <Info size={18} />
          </button>

          <button className="btn btn-ghost" onClick={onClose} title="Close (Esc)">
            <X size={20} />
          </button>
        </div>
      </div>

      {/* Main Viewing Area */}
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', overflow: 'hidden', width: '100%' }}>
        {/* Previous Button */}
        {hasPrev && (
          <button onClick={handlePrev} style={{ position: 'absolute', left: 24, zIndex: 10, background: 'rgba(30,41,59,0.7)', border: '1px solid rgba(255,255,255,0.1)', color: '#FFF', borderRadius: '50%', width: 44, height: 44, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <ChevronLeft size={24} />
          </button>
        )}

        {/* Media Renderers */}
        {file.category === 'photos' && (
          <div style={{ transform: `scale(${zoom}) rotate(${rotation}deg)`, transition: 'transform 0.15s ease-out', maxWidth: '85%', maxHeight: '85%' }}>
            <img src={fileUrl} alt={file.name} style={{ maxWidth: '100%', maxHeight: '80vh', objectFit: 'contain', borderRadius: 8, boxShadow: '0 20px 40px rgba(0,0,0,0.6)' }} />
          </div>
        )}

        {file.category === 'videos' && (
          <div style={{ width: '80%', maxWidth: '1000px', background: '#000', borderRadius: 12, overflow: 'hidden', boxShadow: '0 20px 40px rgba(0,0,0,0.8)' }}>
            <video
              ref={videoRef}
              src={fileUrl}
              style={{ width: '100%', maxHeight: '68vh', display: 'block' }}
              onTimeUpdate={handleTimeUpdate}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              controls={false}
              autoPlay
            />
            {/* Custom VLC-Style Player Bar */}
            <div style={{ padding: '12px 18px', background: 'rgba(15,23,42,0.95)', borderTop: '1px solid rgba(255,255,255,0.08)', display: 'flex', flexDirection: 'column', gap: 8 }}>
              {/* Seekbar */}
              <input
                type="range"
                min={0}
                max={duration || 100}
                value={currentTime}
                onChange={handleSeek}
                style={{ width: '100%', accentColor: '#3B82F6', cursor: 'pointer' }}
              />
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <button onClick={togglePlay} className="btn btn-primary" style={{ borderRadius: '50%', width: 36, height: 36, padding: 0 }}>
                    {isPlaying ? <Pause size={18} /> : <Play size={18} />}
                  </button>
                  <button onClick={toggleMute} className="btn btn-ghost" style={{ padding: 6 }}>
                    {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
                  </button>
                  <span style={{ fontSize: 13, color: '#94A3B8' }}>{formatTime(currentTime)} / {formatTime(duration)}</span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <button onClick={cycleSpeed} className="btn btn-secondary" style={{ padding: '4px 10px', fontSize: 12 }}>
                    {playbackSpeed}x
                  </button>
                  <button onClick={() => videoRef.current?.requestFullscreen()} className="btn btn-ghost" style={{ padding: 6 }}>
                    <Maximize2 size={18} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {file.category === 'music' && (
          <div style={{ width: '450px', background: 'var(--bg-secondary)', padding: 32, borderRadius: 20, textAlign: 'center', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 25px 50px rgba(0,0,0,0.5)' }}>
            <div style={{ width: 120, height: 120, margin: '0 auto 20px', borderRadius: 24, background: 'linear-gradient(135deg, #3B82F6, #8B5CF6)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Volume2 size={48} color="#FFF" />
            </div>
            <h3 style={{ fontSize: 18, fontWeight: 700, marginBottom: 4 }}>{file.name}</h3>
            <p style={{ fontSize: 13, color: '#94A3B8', marginBottom: 24 }}>Audio Player</p>

            <audio
              ref={audioRef}
              src={fileUrl}
              onTimeUpdate={handleTimeUpdate}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              autoPlay
            />

            <input
              type="range"
              min={0}
              max={duration || 100}
              value={currentTime}
              onChange={handleSeek}
              style={{ width: '100%', accentColor: '#3B82F6', cursor: 'pointer', marginBottom: 12 }}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#94A3B8', marginBottom: 20 }}>
              <span>{formatTime(currentTime)}</span>
              <span>{formatTime(duration)}</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 16 }}>
              <button onClick={handlePrev} disabled={!hasPrev} className="btn btn-ghost" style={{ borderRadius: '50%', width: 40, height: 40, padding: 0 }}><SkipBack size={20} /></button>
              <button onClick={togglePlay} className="btn btn-primary" style={{ borderRadius: '50%', width: 52, height: 52, padding: 0 }}>
                {isPlaying ? <Pause size={24} /> : <Play size={24} />}
              </button>
              <button onClick={handleNext} disabled={!hasNext} className="btn btn-ghost" style={{ borderRadius: '50%', width: 40, height: 40, padding: 0 }}><SkipForward size={20} /></button>
            </div>
          </div>
        )}

        {file.category === 'pdf' && (
          <div style={{ width: '85%', height: '82vh', background: '#FFF', borderRadius: 12, overflow: 'hidden', display: 'flex' }}>
            <iframe
              src={`${fileUrl}#page=${pdfPage}&zoom=page-fit`}
              style={{ flex: 1, border: 'none', height: '100%' }}
              title="PDF Reader"
            />
            {/* PDF Notes Panel */}
            <div style={{ width: 280, background: '#1E293B', padding: 16, borderLeft: '1px solid rgba(255,255,255,0.1)', display: 'flex', flexDirection: 'column' }}>
              <h4 style={{ fontSize: 14, fontWeight: 600, color: '#F8FAFC', marginBottom: 12 }}>Notes & Annotations</h4>
              <textarea
                value={pdfNotes}
                onChange={e => setPdfNotes(e.target.value)}
                placeholder="Type bookmarks, study notes, or document summaries..."
                style={{ flex: 1, background: '#0F172A', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, padding: 10, color: '#FFF', fontSize: 13, resize: 'none' }}
              />
            </div>
          </div>
        )}

        {(file.category === 'documents' || file.category === 'spreadsheets') && (
          <div style={{ width: '80%', maxHeight: '80vh', background: '#1E293B', borderRadius: 12, padding: 24, overflow: 'auto', border: '1px solid rgba(255,255,255,0.1)' }}>
            <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 16, color: '#38BDF8' }}>Document Preview: {file.name}</h3>
            {previewContent ? (
              <pre style={{ fontSize: 13, color: '#E2E8F0', whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>{previewContent}</pre>
            ) : (
              <div style={{ textAlign: 'center', padding: '40px 0' }}>
                <FileText size={48} color="#94A3B8" style={{ marginBottom: 12 }} />
                <p style={{ color: '#CBD5E1', marginBottom: 16 }}>Office Document Preview ({file.extension.toUpperCase()})</p>
                <a href={api.getDownloadUrl(file.id)} download={file.name} className="btn btn-primary">
                  <Download size={16} /> Download File to Open
                </a>
              </div>
            )}
          </div>
        )}

        {(file.category === 'presentations' || file.category === 'archives' || file.category === 'others') && (
          <div style={{ width: '480px', maxWidth: '90%', background: '#1E293B', borderRadius: 16, padding: 32, textAlign: 'center', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 25px 50px rgba(0,0,0,0.5)' }}>
            <FileText size={52} color="#3B82F6" style={{ margin: '0 auto 16px' }} />
            <h3 style={{ fontSize: 18, fontWeight: 700, color: '#F8FAFC', marginBottom: 8 }}>{file.name}</h3>
            <p style={{ fontSize: 13, color: '#94A3B8', marginBottom: 20 }}>
              In-browser preview is not available for {(file.extension || file.category).toUpperCase()} files. You can download the original file to open it locally.
            </p>
            <a href={api.getDownloadUrl(file.id)} download={file.name} className="btn btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <Download size={16} /> Download Original File
            </a>
          </div>
        )}

        {/* Next Button */}
        {hasNext && (
          <button onClick={handleNext} style={{ position: 'absolute', right: 24, zIndex: 10, background: 'rgba(30,41,59,0.7)', border: '1px solid rgba(255,255,255,0.1)', color: '#FFF', borderRadius: '50%', width: 44, height: 44, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <ChevronRight size={24} />
          </button>
        )}

        {/* Sidebar Info Panel */}
        {showInfo && (
          <div style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 320, background: '#1E293B', borderLeft: '1px solid rgba(255,255,255,0.1)', padding: 24, zIndex: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h3 style={{ fontSize: 16, fontWeight: 700 }}>File Details</h3>
              <button className="btn btn-ghost" onClick={() => setShowInfo(false)}><X size={16} /></button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14, fontSize: 13, color: '#CBD5E1' }}>
              <div><span style={{ color: '#94A3B8' }}>Filename:</span><br />{file.name}</div>
              <div><span style={{ color: '#94A3B8' }}>Size:</span><br />{(file.size_bytes / (1024 * 1024)).toFixed(2)} MB ({file.size_bytes} bytes)</div>
              <div><span style={{ color: '#94A3B8' }}>MIME Type:</span><br />{file.mime_type}</div>
              <div><span style={{ color: '#94A3B8' }}>SHA-256 Checksum:</span><br /><span className="font-mono" style={{ fontSize: 11, wordBreak: 'break-all' }}>{file.checksum_sha256}</span></div>
              <div><span style={{ color: '#94A3B8' }}>Created:</span><br />{new Date(file.created_at).toLocaleString()}</div>
              <div><span style={{ color: '#94A3B8' }}>Version:</span><br />v{file.current_version_num}</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
