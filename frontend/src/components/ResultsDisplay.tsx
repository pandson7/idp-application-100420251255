import React from 'react';
import { ProcessingResult } from '../App';
import './ResultsDisplay.css';

interface ResultsDisplayProps {
  result: ProcessingResult;
  isProcessing: boolean;
}

const ResultsDisplay: React.FC<ResultsDisplayProps> = ({ result, isProcessing }) => {
  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'UPLOADED': return '⏳';
      case 'OCR_COMPLETE': return '🔍';
      case 'CLASSIFIED': return '📋';
      case 'SUMMARIZED': return '✅';
      case 'ERROR': return '❌';
      default: return '⏳';
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'UPLOADED': return 'Document uploaded, starting OCR...';
      case 'OCR_COMPLETE': return 'OCR complete, classifying document...';
      case 'CLASSIFIED': return 'Classification complete, generating summary...';
      case 'SUMMARIZED': return 'Processing complete!';
      case 'ERROR': return 'Processing failed';
      default: return 'Processing...';
    }
  };

  return (
    <div className="results-display">
      <div className="document-info">
        <h2>📄 {result.fileName}</h2>
        <p>Uploaded: {new Date(result.uploadTimestamp).toLocaleString()}</p>
      </div>

      <div className="processing-status">
        <div className="status-header">
          <span className="status-icon">{getStatusIcon(result.processingStatus)}</span>
          <span className="status-text">{getStatusText(result.processingStatus)}</span>
          {isProcessing && <div className="spinner"></div>}
        </div>
      </div>

      {result.ocrResults && (
        <div className="results-section">
          <h3>🔍 OCR Results</h3>
          <div className="ocr-results">
            <div className="extracted-text">
              <h4>Extracted Text:</h4>
              <div className="text-content">
                {result.ocrResults.extractedText || 'No text extracted'}
              </div>
            </div>
            
            {Object.keys(result.ocrResults.keyValuePairs).length > 0 && (
              <div className="key-value-pairs">
                <h4>Key-Value Pairs:</h4>
                <div className="kv-grid">
                  {Object.entries(result.ocrResults.keyValuePairs).map(([key, value]) => (
                    <div key={key} className="kv-pair">
                      <span className="key">{key}:</span>
                      <span className="value">{value}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {result.classification && (
        <div className="results-section">
          <h3>📋 Document Classification</h3>
          <div className="classification-result">
            <div className="category">
              <strong>Category:</strong> {result.classification.category}
            </div>
            <div className="confidence">
              <strong>Confidence:</strong> {(result.classification.confidence * 100).toFixed(1)}%
            </div>
          </div>
        </div>
      )}

      {result.summary && (
        <div className="results-section">
          <h3>📝 Document Summary</h3>
          <div className="summary-content">
            {result.summary.content}
          </div>
          <div className="summary-info">
            <small>Summary length: {result.summary.length} characters</small>
          </div>
        </div>
      )}

      {result.errors && result.errors.length > 0 && (
        <div className="results-section error-section">
          <h3>❌ Errors</h3>
          <div className="error-list">
            {result.errors.map((error, index) => (
              <div key={index} className="error-item">
                {error}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default ResultsDisplay;
