import { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import FileManagerBrowser from './FileManagerBrowser';
import FileManagerDialog from './FileManagerDialog';
import { MEDIA_TYPES } from './fileManagerMedia';

export default function FileManagerPicker({ purpose, scope, darkMode, onClose, onSelect, onUpload, uploading, uploadError }) {
  const inputRef = useRef(null);
  const [dropError, setDropError] = useState('');
  const { label, accept } = MEDIA_TYPES[purpose];
  const type = label.toLowerCase();
  const uploadFiles = (files) => {
    if (files.length !== 1) {
      setDropError(`Drop one ${type} file at a time.`);
      return;
    }
    setDropError('');
    onUpload(files[0]);
  };

  return (
    <FileManagerBrowser
      collection={{ id: purpose, label: `${label} files` }}
      scope={scope}
      darkMode={darkMode}
      fillHeight
      onUpload={() => inputRef.current?.click()}
      onOpenQuestion={onClose}
      selection={{ label: `Use ${type}`, disabled: uploading, onChoose: (file) => onSelect({ id: file.assetId, fileUrl: file.url }) }}
    >
      {({ explorer }) => (
        <FileManagerDialog title={`Choose ${type} from File Manager`} onClose={onClose} wide fillHeight busy={uploading} onDropFiles={uploadFiles} dropLabel="Drop a file to upload and use it">
          <div className="flex shrink-0 items-center justify-between gap-2">
            <p className="min-w-0 text-sm text-slate-600 dark:text-zinc-300">Select a file or drop one to upload.</p>
            <label className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-xs font-bold text-white hover:bg-teal-800 focus-within:ring-2 focus-within:ring-teal-400 has-disabled:cursor-wait has-disabled:opacity-60">
              <Upload aria-hidden="true" className="size-4" />
              {uploading ? 'Uploading…' : `Upload ${type}`}
              <input
                ref={inputRef}
                type="file"
                aria-label={`Upload ${type}`}
                accept={accept}
                disabled={uploading}
                onChange={(event) => {
                  const input = event.currentTarget;
                  const files = Array.from(input.files);
                  input.value = '';
                  if (files.length) uploadFiles(files);
                }}
                className="sr-only"
              />
            </label>
          </div>
          {(dropError || uploadError) && <p role="alert" className="shrink-0 rounded-lg bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950/50 dark:text-rose-200">{dropError || uploadError}</p>}
          {explorer}
        </FileManagerDialog>
      )}
    </FileManagerBrowser>
  );
}
