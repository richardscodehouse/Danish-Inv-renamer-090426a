
import React, { useState, useCallback, useRef } from 'react';
import type { TrainingExample, InvoiceData } from '../types.ts';
import { useTrainingData } from '../hooks/useTrainingData.ts';
import { extractTextFromPdf } from '../services/pdfService.ts';
import { findInvoiceComponents, extractInvoiceDetails } from '../services/geminiService.ts';
import { FileDropzone } from './FileDropzone.tsx';
import { BrainIcon, FolderOpenIcon, FileUpIcon, FileDownIcon } from './icons.tsx';
import { TrainingDataModal } from './TrainingDataModal.tsx';
import { Loader } from './Loader.tsx';

type Currency = 'kr' | 'SEK' | 'EUR';

interface TrainingFormData {
    invoiceDate?: string;
    companyName?: string;
    invoiceNumber?: string;
    potentialAmounts?: string[];
    selectedAmountIndex?: number;
    currency?: Currency;
    companyNameCleanRule?: string;
    useCalculatedAmount?: boolean;
    fragtAmount?: string;
}

interface TrainingFile {
  id: string;
  file: File;
  data: TrainingFormData;
  status: 'pending' | 'prefilling' | 'ready';
  pdfText?: string;
  initialExtraction?: InvoiceData;
  error?: string; // Add an error field to TrainingFile
}

interface TrainingManagerProps {
  onApiKeyError: () => void;
}

export const TrainingManager: React.FC<TrainingManagerProps> = ({ onApiKeyError }) => {
  const { trainingExamples, addTrainingExample, removeTrainingExample, exportTrainingData, importTrainingData } = useTrainingData();
  const [trainingFiles, setTrainingFiles] = useState<TrainingFile[]>([]
);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);

  const handleFileDrop = useCallback((acceptedFiles: File[]) => {
    const newFiles: TrainingFile[] = acceptedFiles.map(file => ({
      id: `${file.name}-${file.lastModified}`,
      file,
      data: { selectedAmountIndex: 0, currency: 'kr', potentialAmounts: [], useCalculatedAmount: false, fragtAmount: '0,00' },
      status: 'pending',
    }));

    setTrainingFiles(prev => [...prev, ...newFiles].filter((v,i,a)=>a.findIndex(t=>(t.id === v.id))===i));

    newFiles.forEach(async (newFile) => {
      setTrainingFiles(prev => prev.map(tf => 
        tf.id === newFile.id ? { ...tf, status: 'prefilling' } : tf
      ));

      try {
        const text = await extractTextFromPdf(newFile.file);
        let initialData: InvoiceData | null = null;
        try {
          initialData = await extractInvoiceDetails(text, trainingExamples);
        } catch (e) {
          const errorMessage = e instanceof Error ? e.message : 'An unknown error occurred.';
          if (errorMessage.includes("API_KEY_ERROR")) {
            onApiKeyError();
            console.error("API Key invalid during initial extraction. Please re-select key.");
            setTrainingFiles(prev => prev.map(tf => 
              tf.id === newFile.id ? { ...tf, status: 'ready', error: "API Key invalid or not selected." } : tf
            ));
            return; 
          }
          console.warn(`Initial full extraction failed for ${newFile.file.name}, proceeding with amount extraction.`, e);
        }
        
        let amounts: string[] = [];
        let fragtAmount: string | null = null;
        try {
          const components = await findInvoiceComponents(text);
          amounts = components.amounts;
          fragtAmount = components.fragtAmount;
        } catch (e) {
          const errorMessage = e instanceof Error ? e.message : 'An unknown error occurred.';
          if (errorMessage.includes("API_KEY_ERROR")) {
            onApiKeyError();
            console.error("API Key invalid during component extraction. Please re-select key.");
            setTrainingFiles(prev => prev.map(tf => 
              tf.id === newFile.id ? { ...tf, status: 'ready', error: "API Key invalid or not selected." } : tf
            ));
            return; 
          }
          console.warn(`Initial component extraction failed for ${newFile.file.name}.`, e);
        }

        setTrainingFiles(prev => prev.map(tf => 
          tf.id === newFile.id 
          ? { 
              ...tf, 
              status: 'ready',
              pdfText: text,
              initialExtraction: initialData || undefined,
              data: {
                ...tf.data,
                invoiceDate: initialData?.invoiceDate || '',
                companyName: initialData?.companyName || '',
                invoiceNumber: initialData?.invoiceNumber || '',
                potentialAmounts: amounts.length > 0 ? amounts : [''],
                currency: initialData?.currency || 'kr',
                fragtAmount: fragtAmount || '0,00',
              },
              error: undefined // Clear any previous error
            } 
          : tf
        ));
      } catch (error) { // Catch any other unexpected errors during file processing
        const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred.';
        console.error('Failed to prefill form for', newFile.file.name, error);
        setTrainingFiles(prev => prev.map(tf => 
          tf.id === newFile.id ? { ...tf, status: 'ready', data: {...tf.data, potentialAmounts: ['']}, error: errorMessage } : tf
        ));
      }
    });
  }, [trainingExamples, onApiKeyError]);

  const handleDataChange = (id: string, field: keyof TrainingFormData, value: any) => {
    setTrainingFiles(prev => prev.map(tf => {
        if (tf.id === id) {
            const newData = { ...tf.data, [field]: value };
            // If selecting a potential amount, turn off calculated amount flag
            if (field === 'selectedAmountIndex') {
                newData.useCalculatedAmount = false;
            }
            return { ...tf, data: newData };
        }
        return tf;
    }));
  };

  const handleAmountValueChange = (id: string, index: number, value: string) => {
    setTrainingFiles(prev => prev.map(tf => {
      if (tf.id === id) {
        const newAmounts = [...(tf.data.potentialAmounts || [''])];
        newAmounts[index] = value;
        return { ...tf, data: { ...tf.data, potentialAmounts: newAmounts } };
      }
      return tf;
    }));
  };
  
  const handleSaveExamples = async () => {
    setIsProcessing(true);
    for (const trainingFile of trainingFiles) {
        let finalAmountStr: string | undefined;
        let amountCalcRule: TrainingExample['amountCalculationRule'] = undefined;
        let baseAmountForCalc: number | undefined = undefined;
        let fragtAmountForCalc: number | undefined = undefined;


        const baseAmountStr = trainingFile.data.potentialAmounts?.[trainingFile.data.selectedAmountIndex ?? -1];
        const baseAmount = parseFloat(baseAmountStr?.replace(',', '.') ?? 'NaN');
        const fragtAmount = parseFloat(trainingFile.data.fragtAmount?.replace(',', '.') || '0');

        if (trainingFile.data.useCalculatedAmount) {
            if (!isNaN(baseAmount)) {
                const calculatedAmount = (baseAmount * 0.98 * 1.25) + fragtAmount;
                finalAmountStr = calculatedAmount.toFixed(2).replace('.', ',');
                amountCalcRule = 'BELOB_2PERRABAT_PLUS_FRAGT';
                baseAmountForCalc = baseAmount;
                fragtAmountForCalc = fragtAmount;
            }
        } else {
            finalAmountStr = baseAmountStr;
        }

        const isDataComplete = trainingFile.data.companyName && trainingFile.data.invoiceDate && finalAmountStr && trainingFile.data.currency;

        if(!isDataComplete) {
            console.warn(`Skipping ${trainingFile.file.name} due to incomplete data (required: Company, Date, Amount, Currency).`);
            continue;
        }

        if (!trainingFile.pdfText) {
          console.warn(`Skipping ${trainingFile.file.name} because its text content is missing.`);
          continue;
        }

        const formattedAmount = finalAmountStr!.replace(',', '.');
        const example: TrainingExample = {
            id: trainingFile.id,
            pdfFileName: trainingFile.file.name,
            pdfText: trainingFile.pdfText,
            initialExtraction: trainingFile.initialExtraction,
            correctData: {
                companyName: trainingFile.data.companyName!,
                invoiceDate: trainingFile.data.invoiceDate!,
                invoiceNumber: trainingFile.data.invoiceNumber || null,
                totalAmount: parseFloat(formattedAmount),
                currency: trainingFile.data.currency,
            },
            companyNameCleanRule: trainingFile.data.companyNameCleanRule || undefined,
            amountCalculationRule: amountCalcRule,
            baseAmountForCalculation: baseAmountForCalc,
            fragtAmountForCalculation: fragtAmountForCalc,
        };
        addTrainingExample(example);
    }
    setTrainingFiles([]);
    setIsProcessing(false);
  };

  const handleExport = () => {
    const jsonString = exportTrainingData();
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'invoice-training-data.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportClick = () => {
    importInputRef.current?.click();
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result;
      if (typeof text === 'string') {
        const result = importTrainingData(text);
        alert(result.message);
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  };
  
  const inputClass = "w-full bg-brand-bg-dark border border-slate-600 rounded-md p-2 text-sm focus:ring-2 focus:ring-brand-primary focus:border-brand-primary outline-none";

  return (
    <>
      <section className="bg-brand-bg-light p-6 rounded-xl border border-slate-700 shadow-lg h-full flex flex-col">
        <div className="flex items-center gap-3 mb-4">
          <BrainIcon className="w-6 h-6 text-amber-400" />
          <h2 className="text-2xl font-bold">2. Improve AI</h2>
        </div>
        <p className="text-sm text-brand-text-secondary mb-4">
          If the AI makes a mistake, upload the invoice here and provide the correct details. This helps it learn.
        </p>

        <FileDropzone onDrop={handleFileDrop} multiple={true} />
        
        <div className="flex-grow overflow-y-auto mt-4 pr-2 space-y-6">
            {trainingFiles.length > 0 && (
                <div className="space-y-4">
                    <h3 className="font-semibold">New Examples</h3>
                {trainingFiles.map(tf => {
                    const { invoiceDate, companyName, invoiceNumber, potentialAmounts, selectedAmountIndex, currency, useCalculatedAmount, fragtAmount: fragtAmountStr } = tf.data;
                    let previewName = "Fill in required fields to see preview...";
                    
                    const baseAmountStr = potentialAmounts?.[selectedAmountIndex ?? 0] || '0';
                    const baseAmount = parseFloat(baseAmountStr.replace(',', '.'));
                    const fragtAmount = parseFloat(fragtAmountStr?.replace(',', '.') || '0');
                    const amountAfterDiscount = !isNaN(baseAmount) ? baseAmount * 0.98 : NaN;
                    const amountAfterMoms = !isNaN(amountAfterDiscount) ? amountAfterDiscount * 1.25 : NaN;
                    const finalCalculatedAmount = !isNaN(amountAfterMoms) && !isNaN(fragtAmount) ? amountAfterMoms + fragtAmount : NaN;


                    let totalAmountForPreview: string | undefined;
                    if (useCalculatedAmount) {
                         if (!isNaN(finalCalculatedAmount)) {
                            totalAmountForPreview = finalCalculatedAmount.toFixed(2).replace('.', ',');
                         }
                    } else {
                        totalAmountForPreview = potentialAmounts?.[selectedAmountIndex ?? -1];
                    }

                    const currencySymbol = currency || 'kr';

                    if (invoiceDate && companyName && totalAmountForPreview) {
                        try {
                            const date = new Date(invoiceDate);
                            const day = String(date.getDate()).padStart(2, '0');
                            const month = String(date.getMonth() + 1).padStart(2, '0');
                            const year = String(date.getFullYear()).slice(-2);
                            const datePart = `${day}${month}${year}`;

                            const companyPart = companyName.trim().toUpperCase();
                            const invoiceNumPart = invoiceNumber || 'NA';
                            const formattedAmount = totalAmountForPreview.replace(',', '.');
                            const amountValue = parseFloat(formattedAmount);

                            if (!isNaN(amountValue)) {
                                const amountPart = amountValue.toFixed(2).replace('.', '_');
                                previewName = `${datePart} ${companyPart} ${invoiceNumPart} ${amountPart} ${currencySymbol}.pdf`;
                            } else {
                                previewName = "Invalid amount format...";
                            }
                        } catch (e) {
                            previewName = "Invalid date for preview...";
                        }
                    }
              
                    return (
                        <div key={tf.id} className="bg-brand-bg-dark p-4 rounded-lg border border-slate-700 relative">
                            {tf.status === 'prefilling' && (
                                <div className="absolute inset-0 bg-brand-bg-dark/80 flex items-center justify-center rounded-lg z-10">
                                    <Loader />
                                    <p className="ml-2 text-sm text-brand-text-secondary">AI is pre-filling form...</p>
                                </div>
                            )}
                            <p className="text-sm font-medium text-brand-text-secondary truncate mb-3">{tf.file.name}</p>
                            {tf.error && (
                                <div className="bg-red-900/40 text-red-300 text-sm p-3 rounded-md mb-3 border border-red-700">
                                    <p className="font-semibold">Error pre-filling:</p>
                                    <p>{tf.error}</p>
                                </div>
                            )}
                            <div className="space-y-3">
                                <div className="grid grid-cols-2 gap-3">
                                    <input type="date" placeholder="Date (YYYY-MM-DD)" value={tf.data.invoiceDate || ''} onChange={e => handleDataChange(tf.id, 'invoiceDate', e.target.value)} className={inputClass} />
                                    <input type="text" placeholder="Company Name" value={tf.data.companyName || ''} onChange={e => handleDataChange(tf.id, 'companyName', e.target.value)} className={inputClass} />
                                </div>
                                <input type="text" placeholder="Invoice Number" value={tf.data.invoiceNumber || ''} onChange={e => handleDataChange(tf.id, 'invoiceNumber', e.target.value)} className={inputClass} />
                                
                                <div>
                                    <label className="text-xs text-brand-text-secondary font-medium block mb-1">Currency</label>
                                    <div className="flex items-center gap-4 p-3 bg-slate-900/50 rounded-md border border-slate-600">
                                        {(['kr', 'SEK', 'EUR'] as const).map(c => (
                                            <div key={c} className="flex items-center gap-2">
                                                <input 
                                                    type="radio" 
                                                    name={`currencyRadio-${tf.id}`} 
                                                    id={`currencyRadio-${tf.id}-${c}`}
                                                    value={c} 
                                                    checked={tf.data.currency === c} 
                                                    onChange={e => handleDataChange(tf.id, 'currency', e.target.value as Currency)}
                                                    className="w-4 h-4 accent-brand-primary bg-brand-bg-dark border-slate-500 focus:ring-brand-primary" 
                                                />
                                                <label htmlFor={`currencyRadio-${tf.id}-${c}`} className="text-sm">{c}</label>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <div>
                                    <label className="text-xs text-brand-text-secondary font-medium block mb-1">Total Amount (AI found these, select or edit)</label>
                                    <div className="space-y-2 p-3 bg-slate-900/50 rounded-md border border-slate-600">
                                      {(tf.data.potentialAmounts && tf.data.potentialAmounts.length > 0) ? (
                                        tf.data.potentialAmounts.map((amount, index) => (
                                          <div key={index} className="flex items-center gap-3">
                                            <input 
                                              type="radio" 
                                              name={`totalAmountRadio-${tf.id}`} 
                                              value={index} 
                                              checked={!tf.data.useCalculatedAmount && tf.data.selectedAmountIndex === index} 
                                              onChange={e => handleDataChange(tf.id, 'selectedAmountIndex', parseInt(e.target.value, 10))}
                                              className="w-4 h-4 accent-brand-primary bg-brand-bg-dark border-slate-500 focus:ring-brand-primary" 
                                            />
                                            <input 
                                              type="text" 
                                              placeholder={`Amount Option ${index + 1}`} 
                                              value={amount} 
                                              onChange={e => handleAmountValueChange(tf.id, index, e.target.value)} 
                                              className={inputClass} 
                                            />
                                          </div>
                                        ))
                                      ) : (
                                        <div className="flex items-center gap-3">
                                          <input type="radio" name={`totalAmountRadio-${tf.id}`} value={0} checked={!tf.data.useCalculatedAmount} disabled className="w-4 h-4" />
                                          <input 
                                            type="text" 
                                            placeholder="Enter Amount Manually" 
                                            value={tf.data.potentialAmounts?.[0] || ''}
                                            onChange={e => handleAmountValueChange(tf.id, 0, e.target.value)} 
                                            className={inputClass} 
                                          />
                                        </div>
                                      )}
                                      <hr className="border-slate-700 !my-3" />
                                      <div className="space-y-2">
                                        <div className="flex items-center gap-3">
                                            <input 
                                                type="radio" 
                                                name={`totalAmountRadio-${tf.id}`} 
                                                id={`calculatedAmountRadio-${tf.id}`}
                                                checked={!!tf.data.useCalculatedAmount}
                                                onChange={e => handleDataChange(tf.id, 'useCalculatedAmount', e.target.checked)}
                                                className="w-4 h-4 accent-amber-500 bg-brand-bg-dark border-slate-500 focus:ring-amber-500" 
                                            />
                                            <label htmlFor={`calculatedAmountRadio-${tf.id}`} className="flex-1 text-sm font-semibold">Beløb-2PerRabat+Fragt</label>
                                            <input 
                                                type="text"
                                                value={!isNaN(finalCalculatedAmount) ? finalCalculatedAmount.toFixed(2).replace('.', ',') : 'N/A'}
                                                readOnly
                                                className="w-28 bg-brand-bg-dark/50 border border-slate-600 rounded-md p-2 text-sm text-amber-400 font-mono text-right"
                                            />
                                        </div>
                                        {tf.data.useCalculatedAmount && (
                                            <div className="mt-2 ml-7 space-y-2">
                                                <div className="flex items-center gap-2">
                                                    <label htmlFor={`fragtAmount-${tf.id}`} className="text-xs text-brand-text-secondary flex-1">Fragt Amount</label>
                                                    <input 
                                                        id={`fragtAmount-${tf.id}`}
                                                        type="text"
                                                        value={tf.data.fragtAmount || '0,00'}
                                                        onChange={e => handleDataChange(tf.id, 'fragtAmount', e.target.value)}
                                                        className={`${inputClass} w-28 text-right`}
                                                    />
                                                </div>
                                                {!isNaN(finalCalculatedAmount) && (
                                                    <div className="p-3 bg-slate-800 rounded-md border border-slate-600 text-xs space-y-1 font-mono">
                                                        <div className="flex justify-between items-center">
                                                            <span className="text-brand-text-secondary">Base Amount (Beløb):</span>
                                                            <span>{baseAmount.toFixed(2).replace('.', ',')}</span>
                                                        </div>
                                                        <div className="flex justify-between items-center">
                                                            <span className="text-brand-text-secondary">After -2% Discount (x 0.98):</span>
                                                            <span>{amountAfterDiscount.toFixed(2).replace('.', ',')}</span>
                                                        </div>
                                                         <div className="flex justify-between items-center">
                                                            <span className="text-brand-text-secondary">After +25% Moms (x 1.25):</span>
                                                            <span>{amountAfterMoms.toFixed(2).replace('.', ',')}</span>
                                                        </div>
                                                        <div className="flex justify-between items-center">
                                                            <span className="text-brand-text-secondary">Plus Fragt:</span>
                                                            <span>{fragtAmount.toFixed(2).replace('.', ',')}</span>
                                                        </div>
                                                        <div className="flex justify-between items-center border-t border-slate-600 pt-1 mt-1">
                                                            <span className="text-brand-text-secondary">Final Total:</span>
                                                            <span className="font-bold text-amber-400 text-sm">{finalCalculatedAmount.toFixed(2).replace('.', ',')}</span>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                      </div>
                                    </div>
                                </div>
                                
                                <input 
                                    type="text" 
                                    placeholder="Text to remove from Company Name (optional)" 
                                    value={tf.data.companyNameCleanRule || ''} 
                                    onChange={e => handleDataChange(tf.id, 'companyNameCleanRule', e.target.value)} 
                                    className={inputClass} 
                                />
                            </div>
                            <div className="mt-3 p-3 rounded-md bg-slate-900/50">
                                <p className="text-xs text-brand-text-secondary font-medium mb-1">Filename Preview</p>
                                <p className="font-mono text-sm text-blue-300 break-all">{previewName}</p>
                            </div>
                        </div>
                    )
                })}
                <button onClick={handleSaveExamples} disabled={isProcessing} className="w-full bg-amber-500 text-brand-bg-dark font-bold py-2 px-4 rounded-lg hover:bg-amber-400 transition-colors disabled:bg-slate-600">
                    {isProcessing ? 'Saving...' : 'Save Examples'}
                </button>
                </div>
            )}
            
            <div>
                <h3 className="font-semibold mb-2">Saved Examples ({trainingExamples.length})</h3>
                <p className="text-xs text-brand-text-secondary mb-3">
                    Your training data is saved in your browser. Use Import/Export to create backups or move data between browsers.
                </p>
                <input type="file" ref={importInputRef} onChange={handleFileChange} accept=".json" className="hidden" />

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <button 
                        onClick={() => setIsModalOpen(true)}
                        className="w-full flex items-center justify-center gap-2 bg-brand-bg-dark border border-slate-600 text-brand-text-secondary font-semibold py-2 px-3 rounded-lg hover:bg-slate-700 transition-colors text-sm"
                    >
                        <FolderOpenIcon className="w-4 h-4" />
                        View & Delete
                    </button>
                    <button onClick={handleImportClick} className="flex items-center justify-center gap-2 bg-slate-600 text-white font-semibold py-2 px-3 rounded-lg hover:bg-slate-500 transition-colors text-sm">
                        <FileUpIcon className="w-4 h-4" />
                        Import
                    </button>
                    <button 
                        onClick={handleExport}
                        disabled={trainingExamples.length === 0}
                        className="flex items-center justify-center gap-2 bg-slate-600 text-white font-semibold py-2 px-3 rounded-lg hover:bg-slate-500 transition-colors text-sm disabled:bg-slate-700 disabled:text-slate-400 disabled:cursor-not-allowed"
                    >
                        <FileDownIcon className="w-4 h-4" />
                        Export
                    </button>
                </div>
            </div>

            {trainingExamples.length === 0 && trainingFiles.length === 0 && (
                <div className="text-center p-4 border-2 border-dashed border-slate-700 rounded-lg">
                    <p className="text-sm text-brand-text-secondary">No training examples yet. Drop a file to start.</p>
                </div>
            )}
        </div>
      </section>
      <TrainingDataModal 
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        examples={trainingExamples}
        onDelete={removeTrainingExample}
      />
    </>
  );
};