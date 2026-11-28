import { useEffect, useRef, type ReactNode } from 'react';
import {
  Archive, ArchiveRestore, AudioLines, BookOpen, Braces, Combine, Crop, File, FileCode, FileText,
  Files, Fingerprint, FlipHorizontal, Image, Images, KeyRound, Layers3, ListOrdered, Minimize2,
  Presentation, RotateCw, ScanText, Scissors, Table2, TextSelect, Video, X, type LucideIcon,
} from 'lucide-react';
import { imageFormats, type Category, type Format, type Operation } from '../registry';

export const categoryIcon = {
  PDF: FileText,
  Images: Image,
  Documents: BookOpen,
  Spreadsheets: Table2,
  'Text & data': Braces,
  Presentations: Presentation,
  'OCR & scanning': ScanText,
  Audio: AudioLines,
  Video,
  Archives: Archive,
  Utilities: Fingerprint,
} satisfies Record<Category, LucideIcon>;

const operationIcons: Partial<Record<string, LucideIcon>> = {
  'merge-pdf': Combine,
  'split-pdf': Scissors,
  'organize-pdf': Files,
  'pdf-combine': Combine,
  'pdf-text': TextSelect,
  'pdf-number': ListOrdered,
  'pdf-crop': Crop,
  'pdf-pack': Minimize2,
  'native-pdf-compress': Minimize2,
  'native-pdf-protect': KeyRound,
  'native-pdf-unlock': KeyRound,
  'image-compress': Minimize2,
  'image-crop': Crop,
  'image-rotate': RotateCw,
  'image-flip': FlipHorizontal,
  'image-contact': Images,
  'table-csv': Table2,
  'archive-unzip': ArchiveRestore,
  'archive-untar': ArchiveRestore,
  'audio-trim': Scissors,
  'video-trim': Scissors,
};

export function toolIcon(tool: Operation) {
  return operationIcons[tool.id] ?? categoryIcon[tool.category];
}

export function commandShortcut() {
  return /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K';
}

const fileIcons: Partial<Record<Format, LucideIcon>> = {
  pdf: FileText,
  doc: BookOpen, docx: BookOpen, odt: BookOpen, rtf: BookOpen,
  csv: Table2, tsv: Table2, xlsx: Table2, ods: Table2,
  ppt: Presentation, pptx: Presentation, odp: Presentation,
  zip: Archive, tar: Archive, gz: Archive, rar: Archive, '7z': Archive,
  json: Braces, xml: FileCode, html: FileCode, yaml: FileCode,
  txt: FileText, md: FileText, svg: Image, ico: Image,
  aac: AudioLines, flac: AudioLines, m4a: AudioLines, mp3: AudioLines, ogg: AudioLines, opus: AudioLines, wav: AudioLines,
  avi: Video, mkv: Video, mov: Video, mp4: Video, webm: Video,
};

export function FileGlyph({ format }: { format: Format }) {
  const Icon = fileIcons[format] ?? (imageFormats.includes(format) ? Image : File);
  return <span className="file-glyph" aria-hidden="true"><Icon size={19} strokeWidth={1.7} /></span>;
}

export function Brand() {
  return <><span className="brand-icon"><Layers3 size={20} strokeWidth={1.85} /></span><span>Forma<span className="brand-dot">.</span></span></>;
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
