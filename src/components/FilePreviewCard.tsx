import { useEffect, useState } from 'react';
import { Maximize2 } from 'lucide-react';
import { convert, type Input } from '../processing';
import { formatBytes } from '../registry';
import { FileGlyph } from './common';

const imagePreviews = ['png', 'jpg', 'webp', 'gif', 'bmp', 'avif'];

export function FilePreviewCard({ input: { file, format }, open }: { input: Input; open: () => void }) {
  const [src, setSrc] = useState<string>();
  const [failed, setFailed] = useState(false);
  const automatic = imagePreviews.includes(format) || (format === 'pdf' && file.size <= 8 * 1024 ** 2);

  useEffect(() => {
    if (!automatic) return;
    const controller = new AbortController();
    let url: string | undefined;
    async function createPreview() {
      let source: Blob = file;
      if (format === 'pdf') {
        const [result] = await convert({ operation: 'pdf-png', inputs: [{ file, format }], settings: { pages: '1', zoom: 0.5 } }, controller.signal, () => {});
        source = result.blob;
      }
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(source);
      setSrc(url);
    }
    void createPreview().catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [automatic, file, format]);

  return <button className="file-preview-card" onClick={open} aria-label={`Open full preview of ${file.name}`} type="button">
    <span className="preview-card-stage">
      {src && !failed ? <img src={src} alt="" onError={() => setFailed(true)} /> :
        <span className="preview-card-placeholder"><FileGlyph format={format} /><span>{automatic && !failed ? 'Preparing preview…' : 'Open file preview'}</span></span>}
      <span className="preview-card-expand"><Maximize2 size={15} /></span>
    </span>
    <span className="preview-card-meta"><strong title={file.name}>{file.name}</strong><small>{format.toUpperCase()} · {formatBytes(file.size)}</small></span>
  </button>;
}
