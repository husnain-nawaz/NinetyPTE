import { useState } from 'react';
import { uploadMediaFile } from '../../services/superAdminApi';
import FileManagerPicker from '../file-manager/FileManagerPicker';

export default function SeoImagePicker({ darkMode, onSelect, onClose }) {
  const [upload, setUpload] = useState({});

  async function addImage(file) {
    if (upload.pending) return;
    setUpload({ pending: true });
    try {
      const result = await uploadMediaFile(file, { purpose: 'image' });
      if (!result?.fileUrl) throw new Error('No image URL was returned.');
      onSelect(result.fileUrl);
    } catch (error) {
      setUpload({ error: error.message || 'Could not upload the image.' });
    }
  }

  return <FileManagerPicker purpose="image" darkMode={darkMode} uploading={upload.pending} uploadError={upload.error}
    onSelect={({ fileUrl }) => onSelect(fileUrl)} onClose={onClose} onUpload={addImage} />;
}
