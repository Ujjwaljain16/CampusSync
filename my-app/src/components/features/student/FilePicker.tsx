'use client';

import { useId, useState, type DragEvent } from 'react';

interface FilePickerProps {
  file: File | null;
  disabled: boolean;
  onSelect: (file: File) => void;
}

export function FilePicker({ file, disabled, onSelect }: FilePickerProps) {
  const id = useId();
  const [over, setOver] = useState(false);

  function drop(e: DragEvent) {
    e.preventDefault();
    setOver(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped && !disabled) onSelect(dropped);
  }

  return (
    <div
      onDragEnter={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        setOver(false);
      }}
      onDrop={drop}
      className={`rounded border-2 border-dashed p-5 focus-within:border-action sm:p-7 ${over && !disabled ? 'border-action bg-paper' : 'border-[#8c9db0]'}`}
    >
      <label htmlFor={id} className="cs-label">
        Certificate file
      </label>
      <input
        id={id}
        type="file"
        accept="application/pdf,image/png,image/jpeg,image/webp"
        disabled={disabled}
        aria-describedby={`${id}-hint`}
        onChange={(e) => {
          const chosen = e.target.files?.[0];
          if (chosen) onSelect(chosen);
          // Lets the same file be chosen again after it was refused or replaced
          e.target.value = '';
        }}
        className="block w-full max-w-full text-sm file:mr-3 file:min-h-11 file:cursor-pointer file:rounded file:border file:border-solid file:border-[#a9b8c6] file:bg-sheet file:px-4 file:font-semibold file:text-ink"
      />
      <p id={`${id}-hint`} className="cs-muted mt-3 text-sm">
        Choose a file or drop it here. PDF, PNG, JPEG or WebP, up to 10 MB.
      </p>
      {file && (
        <p className="mt-3 break-all" role="status">
          <span className="font-semibold">Chosen:</span> {file.name} ({(file.size / 1024 / 1024).toFixed(2)} MB)
        </p>
      )}
    </div>
  );
}
