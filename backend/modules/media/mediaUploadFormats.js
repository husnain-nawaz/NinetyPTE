const prefix = (file, signature, offset = 0) => file.subarray(offset, offset + signature.length).equals(signature);
const ascii = (file, start, end) => file.toString('ascii', start, end);

function mp4Track(file, type) {
  if (ascii(file, 4, 8) !== 'ftyp') return false;
  for (let offset = file.indexOf('hdlr', 8); offset !== -1; offset = file.indexOf('hdlr', offset + 4)) {
    if (ascii(file, offset + 12, offset + 16) === type) return true;
  }
  return false;
}

function webm(file, type) {
  if (!prefix(file, Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) return false;
  const header = file.subarray(0, 256 * 1024).toString('latin1');
  const hasVideo = /V_(?:VP[89]|AV1|MPEG|THEORA)/.test(header);
  return type === 'video' ? hasVideo : !hasVideo && /A_(?:OPUS|VORBIS|AAC|FLAC|MPEG|PCM)/.test(header);
}

function oggAudio(file) {
  if (ascii(file, 0, 4) !== 'OggS') return false;
  const header = file.subarray(0, 256);
  return ['OpusHead', '\u0001vorbis', 'FLAC', 'Speex   '].some((signature) => header.includes(signature));
}

export function isUploadedMediaFormat(file, mime, purpose) {
  if (purpose === 'resource') return true;
  if (purpose === 'image' && mime.startsWith('image/')) {
    return prefix(file, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ||
      prefix(file, Buffer.from([0xff, 0xd8, 0xff])) || /^GIF8[79]a$/.test(ascii(file, 0, 6)) ||
      (ascii(file, 0, 4) === 'RIFF' && ascii(file, 8, 12) === 'WEBP') ||
      (ascii(file, 4, 8) === 'ftyp' && /^(?:avif|avis|heic|heix|mif1)$/.test(ascii(file, 8, 12))) ||
      ascii(file, 0, 2) === 'BM' || prefix(file, Buffer.from([0, 0, 1, 0])) ||
      (mime === 'image/svg+xml' && /^\s*(?:<\?xml[^?]*\?>\s*)?(?:<!--(?:(?!-->)[\s\S])*-->\s*)*<svg(?:\s|>)/i.test(file.subarray(0, 16384).toString('utf8')));
  }
  if (purpose === 'video') {
    return (mime === 'video/mp4' && mp4Track(file, 'vide')) || (mime === 'video/webm' && webm(file, 'video'));
  }
  if (purpose !== 'question_audio' || !mime.startsWith('audio/')) return false;
  if (mime === 'audio/webm') return webm(file, 'audio');
  if (mime === 'audio/mp4' || mime === 'audio/x-m4a') return mp4Track(file, 'soun') && !mp4Track(file, 'vide');
  return ascii(file, 0, 3) === 'ID3' || (file[0] === 0xff && (file[1] & 0xe0) === 0xe0) ||
    ((ascii(file, 0, 4) === 'RIFF' || ascii(file, 0, 4) === 'RF64') && ascii(file, 8, 12) === 'WAVE') ||
    oggAudio(file) ||
    ascii(file, 0, 4) === 'fLaC' || ascii(file, 0, 6) === '#!AMR\n' ||
    (ascii(file, 0, 4) === 'FORM' && /^(?:AIFF|AIFC)$/.test(ascii(file, 8, 12)));
}
