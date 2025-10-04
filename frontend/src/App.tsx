import React, { useState } from 'react';
import './App.css';
import FileUpload from './components/FileUpload';
import ResultsDisplay from './components/ResultsDisplay';

const API_BASE_URL = 'https://w6vc6c6r9l.execute-api.us-east-1.amazonaws.com/prod';

export interface ProcessingResult {
  documentId: string;
  fileName: string;
  uploadTimestamp: number;
  processingStatus: string;
  ocrResults?: {
    extractedText: string;
    keyValuePairs: Record<string, string>;
  };
  classification?: {
    category: string;
    confidence: number;
  };
  summary?: {
    content: string;
    length: number;
  };
  errors?: string[];
}

function App() {
  const [currentResult, setCurrentResult] = useState<ProcessingResult | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleUploadSuccess = (documentId: string, fileName: string) => {
    setCurrentResult({
      documentId,
      fileName,
      uploadTimestamp: Date.now(),
      processingStatus: 'UPLOADED'
    });
    setIsProcessing(true);
    
    // Poll for results
    pollForResults(documentId);
  };

  const pollForResults = async (documentId: string) => {
    const maxAttempts = 30; // 5 minutes with 10-second intervals
    let attempts = 0;

    const poll = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/results/${documentId}`);
        if (response.ok) {
          const result = await response.json();
          setCurrentResult(result);
          
          if (result.processingStatus === 'SUMMARIZED' || result.processingStatus === 'ERROR') {
            setIsProcessing(false);
            return;
          }
        }
        
        attempts++;
        if (attempts < maxAttempts) {
          setTimeout(poll, 10000); // Poll every 10 seconds
        } else {
          setIsProcessing(false);
        }
      } catch (error) {
        console.error('Error polling for results:', error);
        attempts++;
        if (attempts < maxAttempts) {
          setTimeout(poll, 10000);
        } else {
          setIsProcessing(false);
        }
      }
    };

    poll();
  };

  const handleNewUpload = () => {
    setCurrentResult(null);
    setIsProcessing(false);
  };

  return (
    <div className="App">
      <header className="App-header">
        <h1>Intelligent Document Processing</h1>
        <p>Upload documents for OCR, classification, and summarization</p>
      </header>
      
      <main className="App-main">
        {!currentResult ? (
          <FileUpload 
            apiBaseUrl={API_BASE_URL}
            onUploadSuccess={handleUploadSuccess}
          />
        ) : (
          <div>
            <ResultsDisplay 
              result={currentResult}
              isProcessing={isProcessing}
            />
            <button 
              className="new-upload-btn"
              onClick={handleNewUpload}
            >
              Upload Another Document
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
