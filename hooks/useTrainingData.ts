
import { useState, useEffect, useCallback } from 'react';
import type { TrainingExample } from '../types.ts';

const STORAGE_KEY = 'invoice-training-data';

export const useTrainingData = () => {
  const [trainingExamples, setTrainingExamples] = useState<TrainingExample[]>([]);

  useEffect(() => {
    try {
      const storedData = window.localStorage.getItem(STORAGE_KEY);
      if (storedData) {
        setTrainingExamples(JSON.parse(storedData));
      }
    } catch (error) {
      console.error('Failed to load training data from localStorage', error);
    }
  }, []);

  const saveToLocalStorage = (data: TrainingExample[]) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (error) {
      console.error('Failed to save training data to localStorage', error);
    }
  };

  const addTrainingExample = useCallback((example: TrainingExample) => {
    setTrainingExamples(prevExamples => {
      const existingIndex = prevExamples.findIndex(e => e.id === example.id);
      let newExamples;
      if (existingIndex > -1) {
        newExamples = [...prevExamples];
        newExamples[existingIndex] = example;
      } else {
        newExamples = [...prevExamples, example];
      }
      saveToLocalStorage(newExamples);
      return newExamples;
    });
  }, []);

  const removeTrainingExample = useCallback((id: string) => {
    setTrainingExamples(prevExamples => {
      const newExamples = prevExamples.filter(e => e.id !== id);
      saveToLocalStorage(newExamples);
      return newExamples;
    });
  }, []);

  const exportTrainingData = useCallback(() => {
    return JSON.stringify(trainingExamples, null, 2);
  }, [trainingExamples]);

  const importTrainingData = useCallback((jsonString: string): { success: boolean, message: string } => {
    try {
      const newData = JSON.parse(jsonString);
      // Basic validation
      if (Array.isArray(newData) && newData.every(item => item.id && item.correctData && item.pdfFileName)) {
        setTrainingExamples(newData);
        saveToLocalStorage(newData);
        return { success: true, message: `Successfully imported ${newData.length} examples.` };
      } else {
        throw new Error("Invalid training data format.");
      }
    } catch (error) {
      console.error("Failed to import training data:", error);
      const message = error instanceof Error ? error.message : "An unknown error occurred.";
      return { success: false, message: `Import failed: ${message}` };
    }
  }, []);

  return { trainingExamples, addTrainingExample, removeTrainingExample, exportTrainingData, importTrainingData };
};