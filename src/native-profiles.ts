import type { Format, Operation } from './registry';

type NativeEngine = 'ffmpeg' | 'libreoffice' | 'ghostscript' | 'qpdf' | 'poppler' | '7zip' | 'pdf2docx';
export type NativeProfile = Operation & { execution:'server'; native:NativeEngine; mime:string };
const audio: Format[] = ['mp3','wav','aac','m4a','ogg','opus','flac'];
const video: Format[] = ['mp4','mov','mkv','avi','webm'];
const slides: Format[] = ['ppt','pptx','odp'];
const office: Format[] = ['doc','docx','odt','rtf'];
const workbooks: Format[] = ['xls','xlsx','ods'];
export const nativeMime: Partial<Record<Format,string>> = {
  mp3:'audio/mpeg',wav:'audio/wav',aac:'audio/aac',m4a:'audio/mp4',ogg:'audio/ogg',opus:'audio/ogg',flac:'audio/flac',
  mp4:'video/mp4',mov:'video/quicktime',mkv:'video/x-matroska',avi:'video/x-msvideo',webm:'video/webm',gif:'image/gif',jpg:'image/jpeg',png:'image/png',
  json:'application/json',pdf:'application/pdf',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  odt:'application/vnd.oasis.opendocument.text',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',xls:'application/vnd.ms-excel',ods:'application/vnd.oasis.opendocument.spreadsheet',
  pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',odp:'application/vnd.oasis.opendocument.presentation',zip:'application/zip',
};
function native(id:string,title:string,description:string,category:Operation['category'],engine:NativeEngine,accepts:Format[],output:Format,settings:Operation['settings']=[],warning?:string):NativeProfile {
  return {id,title,description,category,engine,native:engine,execution:'server',accepts,output,settings,warning,mime:nativeMime[output]!};
}
const clip = 'Processes up to three minutes of media. Files are uploaded only after confirmation.';
const rendering = 'Fonts, layouts, animations and interactive features may change.';
const audioTool=(id:string,title:string,description:string,settings:Operation['settings']=[],output:Format='wav')=>native(id,title,description,'Audio','ffmpeg',audio,output,settings,clip);
const videoTool=(id:string,title:string,description:string,settings:Operation['settings']=[],output:Format='mp4')=>native(id,title,description,'Video','ffmpeg',video,output,settings,clip);
export const nativeProfiles:NativeProfile[] = [
  ...audio.filter(format => format !== 'mp3' && format !== 'wav').map(format => audioTool('audio-to-'+format,'Audio to '+format.toUpperCase(),'Encode a compatible audio file.',['bitrate','sampleRate','channels'],format)),
  native('audio-to-mp3','Audio to MP3','Encode AAC, M4A, Ogg, Opus or FLAC as MP3.','Audio','ffmpeg',audio.filter(format=>format!=='wav'&&format!=='mp3'),'mp3',['bitrate','sampleRate','channels'],clip),
  native('audio-to-wav','Audio to WAV','Decode AAC, M4A, Ogg, Opus or FLAC to PCM.','Audio','ffmpeg',audio.filter(format=>format!=='wav'&&format!=='mp3'),'wav',['sampleRate','channels'],clip),
  audioTool('audio-compress','Compress audio','Encode audio as lower bitrate MP3.',['bitrate'],'mp3'),
  {...audioTool('audio-merge','Merge audio','Join up to six compatible audio files into one WAV.'),batch:true},
  audioTool('audio-split','Split audio','Split audio into fixed-length WAV segments in a ZIP.',['count'],'zip'),
  audioTool('audio-trim','Trim audio','Export a time range as WAV.',['start','end']),
  audioTool('audio-channels','Change audio channels','Export mono or stereo PCM.',['channels']),
  audioTool('audio-resample','Change audio sample rate','Choose the output sample rate.',['sampleRate']),
  audioTool('audio-bitrate','Change audio bitrate','Encode MP3 at the selected bitrate.',['bitrate'],'mp3'),
  audioTool('audio-volume','Adjust audio volume','Apply a volume multiplier.',['rate']),
  audioTool('audio-normalize','Normalize audio','Apply FFmpeg loudness normalization.'),
  audioTool('audio-strip','Remove audio metadata','Re-encode audio without container metadata.'),
  ...video.map(format => videoTool('video-to-'+format,'Video to '+format.toUpperCase(),'Encode a compatible video file.',['width','fps'],format)),
  videoTool('video-compress','Compress video','Encode H.264 at the chosen quality.',['quality','width']),
  {...videoTool('video-merge','Merge video clips','Join up to six videos into one 540p MP4 without audio.'),batch:true},
  videoTool('video-trim','Trim video','Export a selected time range.',['start','end']),
  videoTool('video-resolution','Change video resolution','Resize to an even width, preserving aspect ratio.',['width']),
  videoTool('video-fps','Change video frame rate','Set the output frames per second.',['fps']),
  videoTool('video-bitrate','Change video bitrate','Set an average H.264 bitrate.',['bitrate']),
  videoTool('video-mute','Remove video audio','Export the video track without sound.'),
  videoTool('video-gif','Video to GIF','Export a short animated GIF.',['start','end','width','fps'],'gif'),
  videoTool('video-frame','Extract video frame','Save one frame at a selected timestamp.',['start'],'png'),
  videoTool('video-thumbnail','Generate video thumbnail','Save a scaled JPEG at a selected timestamp.',['start','width'],'jpg'),
  videoTool('video-crop','Crop video','Set crop coordinates as x, y, width, height.',['selection']),
  videoTool('video-rotate','Rotate video','Turn the video by 90, 180 or 270 degrees.',['rotation']),
  videoTool('video-speed','Change video playback speed','Speed up or slow down video and audio.',['rate']),
  videoTool('video-strip','Remove video metadata','Re-encode the media without container metadata.'),
  native('video-audio','Extract audio from video','Save the first audio track as MP3.','Video','ffmpeg',video,'mp3',['bitrate'],clip),

  native('native-pdf-docx','PDF to Word','Reconstruct editable paragraphs and tables from a text-layer PDF.','PDF','pdf2docx',['pdf'],'docx',[],'Uses layout reconstruction. Review columns, tables, fonts and complex designs. For scans, run OCR first.'),
  native('office-word-pdf','Word to PDF','Render compatible word-processing files.','PDF','libreoffice',office,'pdf',[],rendering),
  native('office-excel-pdf','Excel to PDF','Render workbook pages with their print settings.','PDF','libreoffice',workbooks,'pdf',[],rendering),
  native('office-slides-pdf','PowerPoint to PDF','Render presentation slides as static PDF pages.','Presentations','libreoffice',slides,'pdf',[],rendering),
  native('office-doc-docx','DOC to DOCX','Convert Word 97–2003 documents to DOCX.','Documents','libreoffice',['doc'],'docx',[],rendering),
  native('office-odt-docx','ODT to DOCX','Convert OpenDocument text to Word.','Documents','libreoffice',['odt'],'docx',[],rendering),
  native('office-rtf-docx','RTF to DOCX','Convert rich text documents to Word.','Documents','libreoffice',['rtf'],'docx',[],rendering),
  native('office-docx-odt','DOCX to ODT','Convert Word documents to OpenDocument text.','Documents','libreoffice',['docx'],'odt',[],rendering),
  native('office-xls-xlsx','XLS to XLSX','Convert legacy Excel workbooks.','Spreadsheets','libreoffice',['xls'],'xlsx',[],rendering),
  native('office-xlsx-xls','XLSX to XLS','Export to the legacy Excel format.','Spreadsheets','libreoffice',['xlsx'],'xls',[],rendering),
  native('office-ods-xlsx','ODS to XLSX','Convert OpenDocument spreadsheets to Excel.','Spreadsheets','libreoffice',['ods'],'xlsx',[],rendering),
  native('office-xlsx-ods','XLSX to ODS','Convert Excel workbooks to OpenDocument spreadsheets.','Spreadsheets','libreoffice',['xlsx'],'ods',[],rendering),
  native('office-ppt-pptx','PPT to PPTX','Convert legacy PowerPoint files.','Presentations','libreoffice',['ppt'],'pptx',[],rendering),
  native('office-odp-pptx','ODP to PPTX','Convert OpenDocument slides to PowerPoint.','Presentations','libreoffice',['odp'],'pptx',[],rendering),
  native('office-pptx-odp','PPTX to ODP','Convert PowerPoint slides to OpenDocument.','Presentations','libreoffice',['pptx'],'odp',[],rendering),
  native('office-slides-png','PowerPoint to PNG','Render selected slides to PNG files in a ZIP.','Presentations','libreoffice',slides,'zip',['pages'],rendering),
  native('office-slides-jpg','PowerPoint to JPG','Render selected slides to JPEG files in a ZIP.','Presentations','libreoffice',slides,'zip',['pages'],rendering),
  native('native-pdf-compress','Compress PDF images','Optimize bitmap images using an adjustable quality preset.','PDF','ghostscript',['pdf'],'pdf',['quality','count'],'Image resolution may decrease. The optional size target is best effort; compare the actual output size.'),
  native('native-pdf-protect','Password-protect PDF','Apply AES-256 PDF encryption with a chosen password.','PDF','qpdf',['pdf'],'pdf',['password']),
  native('native-pdf-unlock','Unlock PDF with password','Remove encryption using the supplied password.','PDF','qpdf',['pdf'],'pdf',['password']),
  native('native-7z-extract','Extract 7Z archive','Extract regular files, optionally matching exact entry paths.','Archives','7zip',['7z'],'zip',['selection']),
  native('native-rar-extract','Extract RAR archive','Extract supported regular files into a ZIP.','Archives','7zip',['rar'],'zip',['selection']),
  native('native-archive-list','Inspect RAR or 7Z archive','Report regular archive entries and their original sizes.','Archives','7zip',['rar','7z'],'json'),
  native('native-pdf-images','Extract embedded PDF images','Extract images at their embedded pixel size into a ZIP.','PDF','poppler',['pdf'],'zip'),
];
