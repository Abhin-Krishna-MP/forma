import { useEffect, useRef, type ReactNode } from 'react';
import { Archive, Braces, File, FileText, Grid2X2, Image, Layers3, Music2, ScanLine, Sheet, X } from 'lucide-react';
import type { Category, Format } from '../registry';

export const categoryIcon = {
  PDF: FileText, Images: Image, Spreadsheets: Sheet, 'Text & data': Braces, Archives: Archive, Utilities: ScanLine, Audio: Music2, Documents: FileText, Presentations: Layers3, 'OCR & scanning': ScanLine, Video: Image,
} satisfies Record<Category, typeof Grid2X2>;

export function FileGlyph({ format }: { format: Format }) {
  const Icon = format === 'pdf' ? FileText : format === 'xlsx' || format === 'csv' || format === 'tsv' ? Sheet : ['png', 'jpg', 'webp', 'gif', 'bmp', 'avif'].includes(format) ? Image : format === 'zip' ? Archive : format === 'json' ? Braces : File;
  return <span className={`file-glyph file-${format}`}><Icon size={19} /></span>;
}

export function Brand() {
  return <><Layers3 className="brand-icon" size={40} strokeWidth={1.3} /><span>Forma<span className="brand-dot">.</span></span></>;
}

export function Modal({ title, close, children, className = '' }: { title: string; close: () => void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return <dialog ref={ref} className={`modal ${className}`} aria-label={title} onCancel={event => { event.preventDefault(); close(); }} onClick={event => { if (event.target === ref.current) close(); }}>
    <div className="modal-inner">
      <header className="modal-header"><h2>{title}</h2><button type="button" className="icon-button" aria-label="Close dialog" onClick={close}><X size={20} /></button></header>
      {children}
    </div>
  </dialog>;
}
