import React, { useState } from 'react';
import { FolderPlus, X } from 'lucide-react';
import { api, FolderItem } from '../services/api.js';

interface NewFolderModalProps {
  parentId: string | null;
  onClose: () => void;
  onFolderCreated: (folder: FolderItem) => void;
}

export const NewFolderModal: React.FC<NewFolderModalProps> = ({ parentId, onClose, onFolderCreated }) => {
  const [name, setName] = useState('');
  const [color, setColor] = useState('#3B82F6');
  const [loading, setLoading] = useState(false);

  const colors = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899'];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setLoading(true);
    try {
      const res = await api.createFolder(name.trim(), parentId, color);
      onFolderCreated(res.folder);
      onClose();
    } catch (err: any) {
      alert(err.message || 'Failed to create folder');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div className="glass-card" style={{ width: '100%', maxWidth: 400, padding: 28 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <FolderPlus size={20} color="#3B82F6" />
            <h3 style={{ fontSize: 16, fontWeight: 700 }}>New Folder</h3>
          </div>
          <button onClick={onClose} className="btn btn-ghost" style={{ padding: 4 }}><X size={18} /></button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>Folder Name</label>
            <input
              type="text"
              className="input"
              style={{ marginTop: 6 }}
              placeholder="e.g. Invoices, Projects, Trip 2026"
              value={name}
              onChange={e => setName(e.target.value)}
              autoFocus
              required
            />
          </div>

          <div>
            <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>Folder Tag Color</label>
            <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
              {colors.map(c => (
                <div
                  key={c}
                  onClick={() => setColor(c)}
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: '50%',
                    background: c,
                    cursor: 'pointer',
                    border: color === c ? '3px solid #FFF' : 'none',
                    boxShadow: color === c ? '0 0 0 2px #3B82F6' : 'none'
                  }}
                />
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
            <button type="button" onClick={onClose} className="btn btn-ghost">Cancel</button>
            <button type="submit" disabled={loading} className="btn btn-primary">
              {loading ? 'Creating...' : 'Create Folder'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
