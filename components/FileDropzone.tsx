

import React, { useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { UploadCloudIcon } from './icons.tsx';

interface FileDropzoneProps {
  onDrop: (acceptedFiles: File[]) => void;
  multiple?: boolean;
}

export const FileDropzone: React.FC<FileDropzoneProps> = ({ onDrop, multiple = false }) => {
  const onDropCallback = useCallback((acceptedFiles: File[]) => {
    onDrop(acceptedFiles);
  }, [onDrop]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop: onDropCallback,
    multiple,
    accept: { 'application/pdf': ['.pdf'] }
  });

  return (
    <div
      {...getRootProps()}
      className={`p-6 border-2 border-dashed rounded-lg cursor-pointer transition-colors
        ${isDragActive ? 'border-brand-primary bg-blue-900/20' : 'border-slate-600 hover:border-slate-500 bg-brand-bg-dark'}`}
    >
      <input {...getInputProps()} />
      <div className="flex flex-col items-center justify-center text-center">
        <UploadCloudIcon className="w-10 h-10 text-slate-500 mb-3" />
        {isDragActive ? (
          <p className="text-brand-text">Drop the file here...</p>
        ) : (
          <p className="text-brand-text-secondary">
            Drag & drop a PDF here, or <span className="font-semibold text-brand-primary">click to select</span>
          </p>
        )}
        <p className="text-xs text-slate-500 mt-1">
          {multiple ? 'Multiple PDFs supported' : 'Single PDF only'}
        </p>
      </div>
    </div>
  );
};