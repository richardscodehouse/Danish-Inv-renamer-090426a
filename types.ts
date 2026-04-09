
export interface InvoiceData {
  invoiceDate: string | null;
  companyName: string | null;
  invoiceNumber: string | null;
  totalAmount: number | null;
  currency?: 'kr' | 'SEK' | 'EUR' | null;
}

export interface TrainingExample {
  id: string;
  pdfFileName: string;
  pdfText: string;
  initialExtraction?: InvoiceData;
  correctData: InvoiceData;
  companyNameCleanRule?: string;
  amountCalculationRule?: 'BELOB_2PERRABAT' | 'BELOB_2PERRABAT_PLUS_FRAGT';
  baseAmountForCalculation?: number;
  fragtAmountForCalculation?: number;
}

// Add the AIStudio interface here
export interface AIStudio {
  hasSelectedApiKey: () => Promise<boolean>;
  openSelectKey: () => Promise<void>;
}