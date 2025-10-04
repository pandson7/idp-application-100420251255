# Design Document

## Architecture Overview

The IDP application follows a serverless architecture using AWS services for scalability and cost-effectiveness. The system consists of a React frontend, API Gateway for REST endpoints, Lambda functions for processing, S3 for document storage, and DynamoDB for results storage.

## System Components

### Frontend Layer
- **React Application**: Simple web interface for document upload and results display
- **File Upload Component**: Handles document selection and upload to S3
- **Results Display Component**: Shows OCR data, classification, and summary results
- **Status Tracking**: Real-time updates on processing progress

### API Layer
- **API Gateway**: RESTful endpoints for frontend communication
- **Upload Endpoint**: Generates pre-signed S3 URLs for direct upload
- **Status Endpoint**: Returns processing status and results
- **Results Endpoint**: Retrieves completed processing results

### Processing Layer
- **Document Upload Handler**: Lambda function triggered by S3 upload events
- **OCR Processor**: Lambda function using Amazon Textract for text extraction
- **Classification Processor**: Lambda function using Amazon Bedrock for document classification
- **Summarization Processor**: Lambda function using Amazon Bedrock for content summarization

### Storage Layer
- **S3 Bucket**: Stores uploaded documents with lifecycle policies
- **DynamoDB Table**: Stores processing results with flexible schema
- **CloudWatch Logs**: Centralized logging for all Lambda functions

## Data Flow Sequence

```
User -> React App -> API Gateway -> Lambda (Upload Handler)
                                      |
                                      v
                                   S3 Bucket
                                      |
                                      v (S3 Event)
                                 OCR Lambda
                                      |
                                      v
                                 DynamoDB
                                      |
                                      v (DynamoDB Stream)
                            Classification Lambda
                                      |
                                      v
                                 DynamoDB
                                      |
                                      v (DynamoDB Stream)
                            Summarization Lambda
                                      |
                                      v
                                 DynamoDB
                                      |
                                      v
React App <- API Gateway <- Status Lambda
```

## Technical Architecture

### AWS Services Used
1. **Amazon S3**: Document storage with event notifications
2. **AWS Lambda**: Serverless compute for all processing functions
3. **Amazon API Gateway**: REST API endpoints
4. **Amazon DynamoDB**: NoSQL database with streams enabled
5. **Amazon Textract**: OCR service for text extraction
6. **Amazon Bedrock**: AI service for classification and summarization
7. **AWS CloudWatch**: Monitoring and logging

### Data Models

#### DynamoDB Schema
```json
{
  "documentId": "string (partition key)",
  "uploadTimestamp": "number",
  "fileName": "string",
  "s3Key": "string",
  "processingStatus": "string", // UPLOADED, OCR_COMPLETE, CLASSIFIED, SUMMARIZED, ERROR
  "ocrResults": {
    "extractedText": "object",
    "keyValuePairs": "object"
  },
  "classification": {
    "category": "string",
    "confidence": "number"
  },
  "summary": {
    "content": "string",
    "length": "number"
  },
  "errors": "array"
}
```

### Security Considerations
- IAM roles with least privilege access
- S3 bucket policies for secure document storage
- API Gateway with CORS configuration
- Lambda execution roles with specific permissions
- DynamoDB access controls

### Performance Optimizations
- DynamoDB provisioned billing mode for consistent performance
- Lambda function optimization for cold start reduction
- S3 transfer acceleration for faster uploads
- CloudWatch monitoring for performance tracking

## Implementation Considerations

### Error Handling
- Comprehensive error logging in CloudWatch
- Retry mechanisms for transient failures
- Graceful degradation for service unavailability
- User-friendly error messages in the frontend

### Scalability
- Serverless architecture scales automatically
- DynamoDB auto-scaling capabilities
- S3 unlimited storage capacity
- Lambda concurrent execution limits

### Monitoring
- CloudWatch metrics for all services
- Custom metrics for processing pipeline
- Alarms for error rates and performance
- Distributed tracing with X-Ray
