
import React, { useState, useCallback } from 'react';
import type { InvoiceData } from '../types.ts';
import { FileDropzone } from './FileDropzone.tsx';
import { Loader } from './Loader.tsx';
import { extractTextFromPdf } from '../services/pdfService.ts';
import { extractInvoiceDetails } from '../services/geminiService.ts';
import { useTrainingData } from '../hooks/useTrainingData.ts';
import { DownloadIcon, SparklesIcon, AlertTriangleIcon, CheckCircleIcon } from './icons.tsx';

interface ProcessedFile {
  id: string;
  originalFile: File;
  status: 'processing' | 'success' | 'error';
  extractedData?: InvoiceData | null;
  newName?: string;
  error?: string;
}

interface InvoiceRenamerProps {
  onApiKeyError: () => void;
}

export const InvoiceRenamer: React.FC<InvoiceRenamerProps> = ({ onApiKeyError }) => {
  const [processedFiles, setProcessedFiles] = useState<ProcessedFile[]>([]);
  const { trainingExamples } = useTrainingData();

  const handleFileDrop = useCallback(async (acceptedFiles: File[]) => {
    const newFiles: ProcessedFile[] = acceptedFiles.map(file => ({
      id: `${file.name}-${file.lastModified}`,
      originalFile: file,
      status: 'processing',
    }));
    setProcessedFiles(newFiles);

    const processFile = async (fileToProcess: ProcessedFile): Promise<ProcessedFile> => {
      try {
        const pdfText = await extractTextFromPdf(fileToProcess.originalFile);
        if (!pdfText.trim()) {
          throw new Error("Could not extract text from PDF. The file might be empty.");
        }
        
        const data = await extractInvoiceDetails(pdfText, trainingExamples);
        
        if (data.invoiceDate && data.companyName && data.totalAmount) {
            const date = new Date(data.invoiceDate);
            const day = String(date.getDate()).padStart(2, '0');
            const month = String(date.getMonth() + 1).padStart(2, '0');
            const year = String(date.getFullYear()).slice(-2);
            const datePart = `${day}${month}${year}`;

            const companyPart = data.companyName.trim().toUpperCase();
            const invoiceNumPart = data.invoiceNumber || 'NA';
            const amountPart = (data.totalAmount?.toFixed(2) || '0.00').replace('.', '_');
            const currencyPart = data.currency || 'kr';
            
            const generatedName = `${datePart} ${companyPart} ${invoiceNumPart} ${amountPart} ${currencyPart}.pdf`;
            return { ...fileToProcess, status: 'success', extractedData: data, newName: generatedName };
        } else {
            throw new Error("Missing required data (Date, Company, Amount) to generate name.");
        }
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred.';
        if (errorMessage.includes("API_KEY_ERROR")) {
          onApiKeyError(); // Trigger API key re-selection in parent component
          return { ...fileToProcess, status: 'error', error: "API Key invalid or not selected. Please re-select key.", newName: 'rename_failed.pdf' };
        }
        return { ...fileToProcess, status: 'error', error: errorMessage, newName: 'rename_failed.pdf' };
      }
    };

    newFiles.forEach(file => {
      processFile(file).then(result => {
        setProcessedFiles(prev =>
          prev.map(p => (p.id === result.id ? result : p))
        );
      });
    });

  }, [trainingExamples, onApiKeyError]);

  const handleDownloadAll = () => {
    const successfulFiles = processedFiles.filter(f => f.status === 'success' && f.newName);
    if (successfulFiles.length === 0) return;

    successfulFiles.forEach(file => {
      const { originalFile, newName } = file;
      const blob = new Blob([originalFile], { type: originalFile.type });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = newName!;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    });
  };

  const successfulCount = processedFiles.filter(f => f.status === 'success').length;
  const isProcessing = processedFiles.some(f => f.status === 'processing');

  const renderFileResult = (file: ProcessedFile) => {
    return (
      <div key={file.id} className="bg-brand-bg-dark p-4 rounded-lg border border-slate-700">
        <div className="flex items-center justify-between mb-3">
          <p className="text-sm font-medium text-brand-text-secondary truncate pr-4">{file.originalFile.name}</p>
          {file.status === 'processing' && <Loader />}
          {file.status === 'success' && <CheckCircleIcon className="w-6 h-6 text-green-400" />}
          {file.status === 'error' && <AlertTriangleIcon className="w-6 h-6 text-red-400" />}
        </div>
        {file.status === 'success' && file.extractedData && (
          <div>
            <p className="font-mono text-sm text-blue-300 break-all">{file.newName}</p>
          </div>
        )}
        {file.status === 'error' && (
          <p className="text-sm text-red-400">{file.error}</p>
        )}
      </div>
    );
  };
  
  return (
    <section className="bg-brand-bg-light p-6 rounded-xl border border-slate-700 shadow-lg h-full">
      <div className="flex items-center gap-3 mb-4">
        <SparklesIcon className="w-6 h-6 text-brand-primary" />
        <h2 className="text-2xl font-bold">1. Rename Invoices</h2>
      </div>
      <FileDropzone onDrop={handleFileDrop} multiple={true} />
      
      {processedFiles.length > 0 && (
        <div className="mt-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
                 <h3 className="text-xl font-semibold text-brand-text">Processing Results</h3>
                <button
                    onClick={handleDownloadAll}
                    disabled={successfulCount === 0 || isProcessing}
                    className="w-full sm:w-auto flex items-center justify-center gap-2 bg-brand-primary text-white font-bold py-2 px-4 rounded-lg hover:bg-blue-600 transition-colors disabled:bg-slate-600 disabled:cursor-not-allowed"
                >
                    <DownloadIcon className="w-5 h-5" />
                    Download All ({successfulCount})
                </button>
            </div>
            <div className="space-y-3 max-h-[400px] overflow-y-auto pr-2">
                {processedFiles.map(renderFileResult)}
            </div>
        </div>
      )}
    </section>
  );
};