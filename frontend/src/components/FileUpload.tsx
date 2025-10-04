import React, { useState } from 'react';
import './FileUpload.css';

interface FileUploadProps {
  apiBaseUrl: string;
  onUploadSuccess: (documentId: string, fileName: string) => void;
}

const FileUpload: React.FC<FileUploadProps> = ({ apiBaseUrl, onUploadSuccess }) => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      // Validate file type
      const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'application/pdf'];
      if (!allowedTypes.includes(file.type)) {
        setError('Please select a valid image file (JPEG, PNG, GIF) or PDF document.');
        return;
      }
      
      // Validate file size (max 10MB)
      if (file.size > 10 * 1024 * 1024) {
        setError('File size must be less than 10MB.');
        return;
      }
      
      setSelectedFile(file);
      setError(null);
    }
  };

  const handleUpload = async () => {
    if (!selectedFile) {
      setError('Please select a file to upload.');
      return;
    }

    setIsUploading(true);
    setError(null);

    try {
      // Step 1: Get pre-signed URL
      const uploadResponse = await fetch(`${apiBaseUrl}/upload`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fileName: selectedFile.name,
          fileType: selectedFile.type,
        }),
      });

      if (!uploadResponse.ok) {
        throw new Error('Failed to get upload URL');
      }

      const { uploadUrl, documentId } = await uploadResponse.json();

      // Step 2: Upload file to S3
      const s3Response = await fetch(uploadUrl, {
        method: 'PUT',
        body: selectedFile,
        headers: {
          'Content-Type': selectedFile.type,
        },
      });

      if (!s3Response.ok) {
        throw new Error('Failed to upload file');
      }

      // Step 3: Notify parent component of successful upload
      onUploadSuccess(documentId, selectedFile.name);
      
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="file-upload">
      <div className="upload-area">
        <div className="upload-icon">📄</div>
        <h3>Upload Document</h3>
        <p>Select an image or PDF document for processing</p>
        
        <input
          type="file"
          id="file-input"
          accept="image/*,.pdf"
          onChange={handleFileSelect}
          disabled={isUploading}
        />
        
        <label htmlFor="file-input" className="file-input-label">
          Choose File
        </label>
        
        {selectedFile && (
          <div className="selected-file">
            <p><strong>Selected:</strong> {selectedFile.name}</p>
            <p><strong>Size:</strong> {(selectedFile.size / 1024 / 1024).toFixed(2)} MB</p>
          </div>
        )}
        
        {error && (
          <div className="error-message">
            {error}
          </div>
        )}
        
        <button
          onClick={handleUpload}
          disabled={!selectedFile || isUploading}
          className="upload-button"
        >
          {isUploading ? 'Uploading...' : 'Upload & Process'}
        </button>
      </div>
    </div>
  );
};

export default FileUpload;
