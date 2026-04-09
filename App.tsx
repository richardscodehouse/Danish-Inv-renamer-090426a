
import React, { useState, useEffect, useCallback } from 'react';
import { InvoiceRenamer } from './components/InvoiceRenamer.tsx';
import { TrainingManager } from './components/TrainingManager.tsx';
import { BrainCircuitIcon } from './components/icons.tsx';
// Add this import statement to import the AIStudio interface
import type { AIStudio } from './types.ts';

// Declare global `window.aistudio` interface for TypeScript
declare global {
  interface Window {
    // Use the imported AIStudio interface for the window.aistudio property
    aistudio: AIStudio;
  }
}

const App: React.FC = () => {
  const [isApiKeySelected, setIsApiKeySelected] = useState<boolean | null>(null);
  const [errorPromptingKey, setErrorPromptingKey] = useState<boolean>(false);

  // Function to check API key status using window.aistudio
  const checkAndSetApiKeyStatus = useCallback(async () => {
    if (window.aistudio && typeof window.aistudio.hasSelectedApiKey === 'function') {
      try {
        const hasKey = await window.aistudio.hasSelectedApiKey();
        setIsApiKeySelected(hasKey);
      } catch (e) {
        console.error("Error checking API key status:", e);
        // If checking fails, assume no key or an issue, prompt for selection.
        setIsApiKeySelected(false);
      }
    } else {
      console.error("window.aistudio API not available. Ensure environment is correct.");
      setIsApiKeySelected(false); // Force user to select key if aistudio API is missing
    }
  }, []);

  // Effect to run on mount to check API key status
  useEffect(() => {
    checkAndSetApiKeyStatus();
  }, [checkAndSetApiKeyStatus]);

  // Function to handle opening the API key selection dialog
  const handleSelectApiKey = useCallback(async () => {
    if (window.aistudio && typeof window.aistudio.openSelectKey === 'function') {
      try {
        await window.aistudio.openSelectKey();
        // Assume success and proceed, as per "Race condition" rule
        setIsApiKeySelected(true); 
        setErrorPromptingKey(false);
      } catch (e) {
        console.error("Failed to open API key selection dialog:", e);
        setErrorPromptingKey(true);
        setIsApiKeySelected(false);
      }
    } else {
      console.error("window.aistudio.openSelectKey not available.");
      setErrorPromptingKey(true);
      setIsApiKeySelected(false);
    }
  }, []);

  // Callback for child components to signal an API key error
  const handleApiKeyError = useCallback(() => {
    setIsApiKeySelected(false); // Reset state to prompt user to re-select
    setErrorPromptingKey(true); // Indicate that an error occurred previously
    handleSelectApiKey(); // Automatically try to open the selector
  }, [handleSelectApiKey]);

  // Render loading state while checking API key
  if (isApiKeySelected === null) {
    return (
      <div className="min-h-screen bg-brand-bg-dark font-sans text-brand-text flex items-center justify-center">
        <div className="flex items-center gap-2 text-xl">
          <BrainCircuitIcon className="w-8 h-8 text-brand-primary animate-pulse" />
          <span>Checking API Key...</span>
        </div>
      </div>
    );
  }

  // Render API key selection screen if no key is selected
  if (!isApiKeySelected) {
    return (
      <div className="min-h-screen bg-brand-bg-dark font-sans text-brand-text flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-brand-bg-light p-8 rounded-xl border border-slate-700 shadow-lg text-center">
          <div className="flex items-center justify-center gap-4 mb-6">
            <BrainCircuitIcon className="w-10 h-10 text-brand-primary" />
            <h1 className="text-3xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-blue-600">
              API Key Required
            </h1>
          </div>
          <p className="text-sm text-brand-text-secondary mb-6">
            This application uses advanced Gemini models. You must select an API key from a paid GCP project.
          </p>
          {errorPromptingKey && (
            <p className="text-red-400 text-sm mb-4">
              An API error occurred, or the key was invalid. Please re-select your API key.
            </p>
          )}
          <button
            onClick={handleSelectApiKey}
            className="w-full bg-brand-primary text-white font-bold py-3 px-4 rounded-lg hover:bg-blue-600 transition-colors"
          >
            Select API Key
          </button>
          <p className="text-xs text-brand-text-secondary mt-6">
            For more information on billing, visit{' '}
            <a
              href="ai.google.dev/gemini-api/docs/billing"
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-400 hover:underline"
            >
              ai.google.dev/gemini-api/docs/billing
            </a>.
          </p>
        </div>
      </div>
    );
  }

  // Render the main application if API key is selected
  return (
    <div className="min-h-screen bg-brand-bg-dark font-sans text-brand-text">
      <main className="container mx-auto px-4 py-8 md:py-12">
        <header className="text-center mb-12">
          <div className="flex items-center justify-center gap-4 mb-4">
            <BrainCircuitIcon className="w-12 h-12 text-brand-primary" />
            <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-blue-600">
              Danish Invoice Renamer AI
            </h1>
          </div>
          <p className="max-w-3xl mx-auto text-lg text-brand-text-secondary">
            Upload an invoice to automatically rename it based on its content. Improve accuracy by providing examples for different invoice layouts.
          </p>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
          <div className="lg:col-span-3">
            <InvoiceRenamer onApiKeyError={handleApiKeyError} />
          </div>
          <div className="lg:col-span-2">
            <TrainingManager onApiKeyError={handleApiKeyError} />
          </div>
        </div>
        
        <footer className="text-center mt-12 text-sm text-brand-text-secondary">
            <p>&copy; 2024 AI Invoice Tools. All rights reserved.</p>
        </footer>
      </main>
    </div>
  );
};

export default App;