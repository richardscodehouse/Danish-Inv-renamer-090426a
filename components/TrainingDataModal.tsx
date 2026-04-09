
import React, { useEffect } from 'react';
import type { TrainingExample } from '../types.ts';
import { TrashIcon, XIcon } from './icons.tsx';

interface TrainingDataModalProps {
  isOpen: boolean;
  onClose: () => void;
  examples: TrainingExample[];
  onDelete: (id: string) => void;
}

export const TrainingDataModal: React.FC<TrainingDataModalProps> = ({ isOpen, onClose, examples, onDelete }) => {
  useEffect(() => {
    const handleEsc = (event: KeyboardEvent) => {
       if (event.key === 'Escape') {
          onClose();
       }
    };
    if (isOpen) {
        window.addEventListener('keydown', handleEsc);
    }

    return () => {
        window.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div 
        className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" 
        aria-modal="true" 
        role="dialog"
        onClick={onClose}
    >
      <div 
        className="bg-brand-bg-light w-full max-w-2xl rounded-xl border border-slate-700 shadow-lg flex flex-col max-h-[90vh]"
        onClick={e => e.stopPropagation()}
      >
        <header className="flex items-center justify-between p-4 border-b border-slate-700 shrink-0">
          <h2 className="text-xl font-bold">Saved Training Examples</h2>
          <button onClick={onClose} className="p-1 rounded-full hover:bg-slate-700" aria-label="Close modal">
            <XIcon className="w-6 h-6" />
          </button>
        </header>
        <main className="p-6 overflow-y-auto space-y-4">
          {examples.length === 0 ? (
            <p className="text-center text-brand-text-secondary py-8">No training examples have been saved yet.</p>
          ) : (
            examples.map(ex => (
              <div key={ex.id} className="bg-brand-bg-dark p-4 rounded-lg border border-slate-700 flex items-start justify-between gap-4">
                <div className="flex-1 space-y-2 text-sm min-w-0">
                  <p className="font-semibold text-brand-text truncate" title={ex.pdfFileName}>{ex.pdfFileName}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs font-mono">
                    <p className="truncate"><span className="text-brand-text-secondary">Date:</span> {ex.correctData.invoiceDate}</p>
                    <p className="truncate"><span className="text-brand-text-secondary">Company:</span> {ex.correctData.companyName}</p>
                    <p className="truncate"><span className="text-brand-text-secondary">Invoice #:</span> {ex.correctData.invoiceNumber}</p>
                    <p className="truncate"><span className="text-brand-text-secondary">Amount:</span> {ex.correctData.totalAmount}</p>
                    {ex.companyNameCleanRule && (
                        <p className="truncate sm:col-span-2"><span className="text-brand-text-secondary">Clean Rule:</span> Remove "{ex.companyNameCleanRule}"</p>
                    )}
                    {ex.amountCalculationRule === 'BELOB_2PERRABAT' && (
                        <p className="truncate sm:col-span-2"><span className="text-brand-text-secondary">Amount Rule:</span> Beløb-2PerRabat</p>
                    )}
                    {ex.amountCalculationRule === 'BELOB_2PERRABAT_PLUS_FRAGT' && (
                        <p className="truncate sm:col-span-2"><span className="text-brand-text-secondary">Amount Rule:</span> Beløb-2PerRabat+Fragt</p>
                    )}
                  </div>
                </div>
                <button 
                  onClick={() => onDelete(ex.id)} 
                  className="text-slate-400 hover:text-red-400 p-2 rounded-md shrink-0 bg-slate-700/50 hover:bg-red-900/40 transition-colors" 
                  aria-label={`Delete example ${ex.pdfFileName}`}
                >
                  <TrashIcon className="w-5 h-5" />
                </button>
              </div>
            ))
          )}
        </main>
        <footer className="flex items-center justify-end p-4 border-t border-slate-700 shrink-0">
            <button onClick={onClose} className="bg-brand-primary text-white font-bold py-2 px-4 rounded-lg hover:bg-blue-600 transition-colors">
                Close
            </button>
        </footer>
      </div>
    </div>
  );
};