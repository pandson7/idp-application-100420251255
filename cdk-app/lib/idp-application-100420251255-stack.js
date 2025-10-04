"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || function (mod) {
    if (mod && mod.__esModule) return mod;
    var result = {};
    if (mod != null) for (var k in mod) if (k !== "default" && Object.prototype.hasOwnProperty.call(mod, k)) __createBinding(result, mod, k);
    __setModuleDefault(result, mod);
    return result;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.IdpApplication100420251255Stack = void 0;
const cdk = __importStar(require("aws-cdk-lib"));
const s3 = __importStar(require("aws-cdk-lib/aws-s3"));
const dynamodb = __importStar(require("aws-cdk-lib/aws-dynamodb"));
const lambda = __importStar(require("aws-cdk-lib/aws-lambda"));
const apigateway = __importStar(require("aws-cdk-lib/aws-apigateway"));
const iam = __importStar(require("aws-cdk-lib/aws-iam"));
const s3n = __importStar(require("aws-cdk-lib/aws-s3-notifications"));
class IdpApplication100420251255Stack extends cdk.Stack {
    constructor(scope, id, props) {
        super(scope, id, props);
        // DynamoDB Table for storing processing results
        const resultsTable = new dynamodb.Table(this, 'ResultsTable100420251255', {
            tableName: 'idp-results-100420251255',
            partitionKey: { name: 'documentId', type: dynamodb.AttributeType.STRING },
            billingMode: dynamodb.BillingMode.PROVISIONED,
            readCapacity: 5,
            writeCapacity: 5,
            stream: dynamodb.StreamViewType.NEW_AND_OLD_IMAGES,
            removalPolicy: cdk.RemovalPolicy.DESTROY
        });
        // S3 Bucket for document storage
        const documentBucket = new s3.Bucket(this, 'DocumentBucket100420251255', {
            bucketName: `idp-documents-100420251255-${this.account}`,
            cors: [{
                    allowedMethods: [s3.HttpMethods.GET, s3.HttpMethods.POST, s3.HttpMethods.PUT],
                    allowedOrigins: ['*'],
                    allowedHeaders: ['*'],
                }],
            removalPolicy: cdk.RemovalPolicy.DESTROY,
            autoDeleteObjects: true
        });
        // IAM Role for Lambda functions
        const lambdaRole = new iam.Role(this, 'LambdaRole100420251255', {
            assumedBy: new iam.ServicePrincipal('lambda.amazonaws.com'),
            managedPolicies: [
                iam.ManagedPolicy.fromAwsManagedPolicyName('service-role/AWSLambdaBasicExecutionRole')
            ],
            inlinePolicies: {
                BedrockAccess: new iam.PolicyDocument({
                    statements: [
                        new iam.PolicyStatement({
                            effect: iam.Effect.ALLOW,
                            actions: [
                                'bedrock:InvokeModel',
                                'bedrock:InvokeModelWithResponseStream'
                            ],
                            resources: [
                                'arn:aws:bedrock:*:*:inference-profile/global.anthropic.claude-sonnet-4-20250514-v1:0',
                                'arn:aws:bedrock:*::foundation-model/anthropic.claude-sonnet-4-20250514-v1:0'
                            ]
                        })
                    ]
                }),
                TextractAccess: new iam.PolicyDocument({
                    statements: [
                        new iam.PolicyStatement({
                            effect: iam.Effect.ALLOW,
                            actions: [
                                'textract:DetectDocumentText',
                                'textract:AnalyzeDocument'
                            ],
                            resources: ['*']
                        })
                    ]
                }),
                S3Access: new iam.PolicyDocument({
                    statements: [
                        new iam.PolicyStatement({
                            effect: iam.Effect.ALLOW,
                            actions: ['s3:GetObject', 's3:PutObject'],
                            resources: [documentBucket.bucketArn + '/*']
                        })
                    ]
                }),
                DynamoDBAccess: new iam.PolicyDocument({
                    statements: [
                        new iam.PolicyStatement({
                            effect: iam.Effect.ALLOW,
                            actions: [
                                'dynamodb:PutItem',
                                'dynamodb:GetItem',
                                'dynamodb:UpdateItem',
                                'dynamodb:Query',
                                'dynamodb:Scan',
                                'dynamodb:DescribeStream',
                                'dynamodb:GetRecords',
                                'dynamodb:GetShardIterator',
                                'dynamodb:ListStreams'
                            ],
                            resources: [
                                resultsTable.tableArn,
                                resultsTable.tableArn + '/stream/*'
                            ]
                        })
                    ]
                })
            }
        });
        // Upload Handler Lambda
        const uploadHandler = new lambda.Function(this, 'UploadHandler100420251255', {
            functionName: 'idp-upload-handler-100420251255',
            runtime: lambda.Runtime.NODEJS_18_X,
            handler: 'index.handler',
            code: lambda.Code.fromInline(`
        const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
        const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
        const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
        const { DynamoDBDocumentClient, PutCommand } = require('@aws-sdk/lib-dynamodb');
        const { randomUUID } = require('crypto');

        const s3Client = new S3Client({ region: process.env.AWS_REGION });
        const dynamoClient = new DynamoDBClient({ region: process.env.AWS_REGION });
        const docClient = DynamoDBDocumentClient.from(dynamoClient);

        exports.handler = async (event) => {
          const headers = {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Headers': 'Content-Type',
            'Access-Control-Allow-Methods': 'OPTIONS,POST,GET'
          };

          if (event.httpMethod === 'OPTIONS') {
            return { statusCode: 200, headers };
          }

          try {
            const body = JSON.parse(event.body);
            const { fileName, fileType } = body;
            
            const documentId = randomUUID();
            const s3Key = \`documents/\${documentId}/\${fileName}\`;
            
            // Generate pre-signed URL
            const command = new PutObjectCommand({
              Bucket: process.env.BUCKET_NAME,
              Key: s3Key,
              ContentType: fileType
            });
            
            const uploadUrl = await getSignedUrl(s3Client, command, { expiresIn: 300 });
            
            // Initialize document record
            await docClient.send(new PutCommand({
              TableName: process.env.TABLE_NAME,
              Item: {
                documentId,
                fileName,
                s3Key,
                uploadTimestamp: Date.now(),
                processingStatus: 'UPLOADED'
              }
            }));
            
            return {
              statusCode: 200,
              headers,
              body: JSON.stringify({ uploadUrl, documentId })
            };
          } catch (error) {
            console.error('Error:', error);
            return {
              statusCode: 500,
              headers,
              body: JSON.stringify({ error: error.message })
            };
          }
        };
      `),
            environment: {
                BUCKET_NAME: documentBucket.bucketName,
                TABLE_NAME: resultsTable.tableName
            },
            role: lambdaRole
        });
        // OCR Processor Lambda
        const ocrProcessor = new lambda.Function(this, 'OcrProcessor100420251255', {
            functionName: 'idp-ocr-processor-100420251255',
            runtime: lambda.Runtime.NODEJS_18_X,
            handler: 'index.handler',
            timeout: cdk.Duration.minutes(5),
            code: lambda.Code.fromInline(`
        const { TextractClient, AnalyzeDocumentCommand } = require('@aws-sdk/client-textract');
        const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
        const { DynamoDBDocumentClient, UpdateCommand } = require('@aws-sdk/lib-dynamodb');

        const textractClient = new TextractClient({ region: process.env.AWS_REGION });
        const dynamoClient = new DynamoDBClient({ region: process.env.AWS_REGION });
        const docClient = DynamoDBDocumentClient.from(dynamoClient);

        exports.handler = async (event) => {
          for (const record of event.Records) {
            if (record.eventName.startsWith('ObjectCreated')) {
              const bucketName = record.s3.bucket.name;
              const objectKey = decodeURIComponent(record.s3.object.key.replace(/\\+/g, ' '));
              
              try {
                // Extract document ID from S3 key
                const documentId = objectKey.split('/')[1];
                
                // Perform OCR using Textract
                const command = new AnalyzeDocumentCommand({
                  Document: {
                    S3Object: {
                      Bucket: bucketName,
                      Name: objectKey
                    }
                  },
                  FeatureTypes: ['FORMS', 'TABLES']
                });
                
                const textractResult = await textractClient.send(command);
                
                // Process OCR results into key-value pairs
                const keyValuePairs = {};
                const extractedText = textractResult.Blocks
                  .filter(block => block.BlockType === 'LINE')
                  .map(block => block.Text)
                  .join('\\n');
                
                // Extract key-value pairs from FORM blocks
                const keyBlocks = textractResult.Blocks.filter(block => block.BlockType === 'KEY_VALUE_SET' && block.EntityTypes?.includes('KEY'));
                const valueBlocks = textractResult.Blocks.filter(block => block.BlockType === 'KEY_VALUE_SET' && block.EntityTypes?.includes('VALUE'));
                
                keyBlocks.forEach(keyBlock => {
                  const keyText = getTextFromBlock(keyBlock, textractResult.Blocks);
                  const valueRelationship = keyBlock.Relationships?.find(rel => rel.Type === 'VALUE');
                  if (valueRelationship) {
                    const valueBlock = valueBlocks.find(vb => vb.Id === valueRelationship.Ids[0]);
                    if (valueBlock) {
                      const valueText = getTextFromBlock(valueBlock, textractResult.Blocks);
                      keyValuePairs[keyText] = valueText;
                    }
                  }
                });
                
                // Update DynamoDB with OCR results
                await docClient.send(new UpdateCommand({
                  TableName: process.env.TABLE_NAME,
                  Key: { documentId },
                  UpdateExpression: 'SET ocrResults = :ocr, processingStatus = :status',
                  ExpressionAttributeValues: {
                    ':ocr': {
                      extractedText,
                      keyValuePairs
                    },
                    ':status': 'OCR_COMPLETE'
                  }
                }));
                
              } catch (error) {
                console.error('OCR processing error:', error);
                await docClient.send(new UpdateCommand({
                  TableName: process.env.TABLE_NAME,
                  Key: { documentId: objectKey.split('/')[1] },
                  UpdateExpression: 'SET processingStatus = :status, errors = list_append(if_not_exists(errors, :empty_list), :error)',
                  ExpressionAttributeValues: {
                    ':status': 'ERROR',
                    ':error': [error.message],
                    ':empty_list': []
                  }
                }));
              }
            }
          }
        };
        
        function getTextFromBlock(block, allBlocks) {
          if (block.Relationships) {
            const childRelationship = block.Relationships.find(rel => rel.Type === 'CHILD');
            if (childRelationship) {
              return childRelationship.Ids
                .map(id => allBlocks.find(b => b.Id === id))
                .filter(b => b && b.BlockType === 'WORD')
                .map(b => b.Text)
                .join(' ');
            }
          }
          return block.Text || '';
        }
      `),
            environment: {
                TABLE_NAME: resultsTable.tableName
            },
            role: lambdaRole
        });
        // Classification Processor Lambda
        const classificationProcessor = new lambda.Function(this, 'ClassificationProcessor100420251255', {
            functionName: 'idp-classification-processor-100420251255',
            runtime: lambda.Runtime.NODEJS_18_X,
            handler: 'index.handler',
            timeout: cdk.Duration.minutes(5),
            code: lambda.Code.fromInline(`
        const { BedrockRuntimeClient, InvokeModelCommand } = require('@aws-sdk/client-bedrock-runtime');
        const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
        const { DynamoDBDocumentClient, UpdateCommand } = require('@aws-sdk/lib-dynamodb');

        const bedrockClient = new BedrockRuntimeClient({ region: process.env.AWS_REGION });
        const dynamoClient = new DynamoDBClient({ region: process.env.AWS_REGION });
        const docClient = DynamoDBDocumentClient.from(dynamoClient);

        const CATEGORIES = ['Dietary Supplement', 'Stationery', 'Kitchen Supplies', 'Medicine', 'Driver License', 'Invoice', 'W2', 'Other'];

        exports.handler = async (event) => {
          for (const record of event.Records) {
            if (record.eventName === 'INSERT' || record.eventName === 'MODIFY') {
              const newImage = record.dynamodb.NewImage;
              
              if (newImage.processingStatus?.S === 'OCR_COMPLETE') {
                const documentId = newImage.documentId.S;
                const extractedText = newImage.ocrResults?.M?.extractedText?.S || '';
                
                try {
                  const prompt = \`Classify the following document text into one of these categories: \${CATEGORIES.join(', ')}.
                  
                  Document text:
                  \${extractedText}
                  
                  Respond with only the category name from the list above.\`;
                  
                  const command = new InvokeModelCommand({
                    modelId: 'global.anthropic.claude-sonnet-4-20250514-v1:0',
                    contentType: 'application/json',
                    accept: 'application/json',
                    body: JSON.stringify({
                      anthropic_version: 'bedrock-2023-05-31',
                      max_tokens: 100,
                      messages: [{
                        role: 'user',
                        content: prompt
                      }]
                    })
                  });
                  
                  const response = await bedrockClient.send(command);
                  const responseBody = JSON.parse(new TextDecoder().decode(response.body));
                  const classification = responseBody.content[0].text.trim();
                  
                  // Validate classification
                  const validCategory = CATEGORIES.includes(classification) ? classification : 'Other';
                  
                  await docClient.send(new UpdateCommand({
                    TableName: process.env.TABLE_NAME,
                    Key: { documentId },
                    UpdateExpression: 'SET classification = :classification, processingStatus = :status',
                    ExpressionAttributeValues: {
                      ':classification': {
                        category: validCategory,
                        confidence: 0.8
                      },
                      ':status': 'CLASSIFIED'
                    }
                  }));
                  
                } catch (error) {
                  console.error('Classification error:', error);
                  await docClient.send(new UpdateCommand({
                    TableName: process.env.TABLE_NAME,
                    Key: { documentId },
                    UpdateExpression: 'SET classification = :classification, processingStatus = :status, errors = list_append(if_not_exists(errors, :empty_list), :error)',
                    ExpressionAttributeValues: {
                      ':classification': { category: 'Other', confidence: 0.0 },
                      ':status': 'CLASSIFIED',
                      ':error': [error.message],
                      ':empty_list': []
                    }
                  }));
                }
              }
            }
          }
        };
      `),
            environment: {
                TABLE_NAME: resultsTable.tableName
            },
            role: lambdaRole
        });
        // Summarization Processor Lambda
        const summarizationProcessor = new lambda.Function(this, 'SummarizationProcessor100420251255', {
            functionName: 'idp-summarization-processor-100420251255',
            runtime: lambda.Runtime.NODEJS_18_X,
            handler: 'index.handler',
            timeout: cdk.Duration.minutes(5),
            code: lambda.Code.fromInline(`
        const { BedrockRuntimeClient, InvokeModelCommand } = require('@aws-sdk/client-bedrock-runtime');
        const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
        const { DynamoDBDocumentClient, UpdateCommand } = require('@aws-sdk/lib-dynamodb');

        const bedrockClient = new BedrockRuntimeClient({ region: process.env.AWS_REGION });
        const dynamoClient = new DynamoDBClient({ region: process.env.AWS_REGION });
        const docClient = DynamoDBDocumentClient.from(dynamoClient);

        exports.handler = async (event) => {
          for (const record of event.Records) {
            if (record.eventName === 'INSERT' || record.eventName === 'MODIFY') {
              const newImage = record.dynamodb.NewImage;
              
              if (newImage.processingStatus?.S === 'CLASSIFIED') {
                const documentId = newImage.documentId.S;
                const extractedText = newImage.ocrResults?.M?.extractedText?.S || '';
                
                try {
                  const prompt = \`Provide a concise summary of the following document text in 2-3 sentences:
                  
                  \${extractedText}\`;
                  
                  const command = new InvokeModelCommand({
                    modelId: 'global.anthropic.claude-sonnet-4-20250514-v1:0',
                    contentType: 'application/json',
                    accept: 'application/json',
                    body: JSON.stringify({
                      anthropic_version: 'bedrock-2023-05-31',
                      max_tokens: 200,
                      messages: [{
                        role: 'user',
                        content: prompt
                      }]
                    })
                  });
                  
                  const response = await bedrockClient.send(command);
                  const responseBody = JSON.parse(new TextDecoder().decode(response.body));
                  const summary = responseBody.content[0].text.trim();
                  
                  await docClient.send(new UpdateCommand({
                    TableName: process.env.TABLE_NAME,
                    Key: { documentId },
                    UpdateExpression: 'SET summary = :summary, processingStatus = :status',
                    ExpressionAttributeValues: {
                      ':summary': {
                        content: summary,
                        length: summary.length
                      },
                      ':status': 'SUMMARIZED'
                    }
                  }));
                  
                } catch (error) {
                  console.error('Summarization error:', error);
                  await docClient.send(new UpdateCommand({
                    TableName: process.env.TABLE_NAME,
                    Key: { documentId },
                    UpdateExpression: 'SET processingStatus = :status, errors = list_append(if_not_exists(errors, :empty_list), :error)',
                    ExpressionAttributeValues: {
                      ':status': 'ERROR',
                      ':error': [error.message],
                      ':empty_list': []
                    }
                  }));
                }
              }
            }
          }
        };
      `),
            environment: {
                TABLE_NAME: resultsTable.tableName
            },
            role: lambdaRole
        });
        // Results Retrieval Lambda
        const resultsRetriever = new lambda.Function(this, 'ResultsRetriever100420251255', {
            functionName: 'idp-results-retriever-100420251255',
            runtime: lambda.Runtime.NODEJS_18_X,
            handler: 'index.handler',
            code: lambda.Code.fromInline(`
        const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
        const { DynamoDBDocumentClient, GetCommand } = require('@aws-sdk/lib-dynamodb');

        const dynamoClient = new DynamoDBClient({ region: process.env.AWS_REGION });
        const docClient = DynamoDBDocumentClient.from(dynamoClient);

        exports.handler = async (event) => {
          const headers = {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Headers': 'Content-Type',
            'Access-Control-Allow-Methods': 'OPTIONS,POST,GET'
          };

          if (event.httpMethod === 'OPTIONS') {
            return { statusCode: 200, headers };
          }

          try {
            const documentId = event.pathParameters.documentId;
            
            const result = await docClient.send(new GetCommand({
              TableName: process.env.TABLE_NAME,
              Key: { documentId }
            }));
            
            if (!result.Item) {
              return {
                statusCode: 404,
                headers,
                body: JSON.stringify({ error: 'Document not found' })
              };
            }
            
            return {
              statusCode: 200,
              headers,
              body: JSON.stringify(result.Item)
            };
          } catch (error) {
            console.error('Error:', error);
            return {
              statusCode: 500,
              headers,
              body: JSON.stringify({ error: error.message })
            };
          }
        };
      `),
            environment: {
                TABLE_NAME: resultsTable.tableName
            },
            role: lambdaRole
        });
        // S3 Event Notification to trigger OCR
        documentBucket.addEventNotification(s3.EventType.OBJECT_CREATED, new s3n.LambdaDestination(ocrProcessor), { prefix: 'documents/' });
        // DynamoDB Stream to trigger classification and summarization
        const classificationEventSource = new lambda.EventSourceMapping(this, 'ClassificationEventSource100420251255', {
            target: classificationProcessor,
            eventSourceArn: resultsTable.tableStreamArn,
            startingPosition: lambda.StartingPosition.LATEST,
            batchSize: 1
        });
        const summarizationEventSource = new lambda.EventSourceMapping(this, 'SummarizationEventSource100420251255', {
            target: summarizationProcessor,
            eventSourceArn: resultsTable.tableStreamArn,
            startingPosition: lambda.StartingPosition.LATEST,
            batchSize: 1
        });
        // API Gateway
        const api = new apigateway.RestApi(this, 'IdpApi100420251255', {
            restApiName: 'idp-api-100420251255',
            defaultCorsPreflightOptions: {
                allowOrigins: apigateway.Cors.ALL_ORIGINS,
                allowMethods: apigateway.Cors.ALL_METHODS,
                allowHeaders: ['Content-Type', 'Authorization']
            }
        });
        // API Gateway endpoints
        const uploadIntegration = new apigateway.LambdaIntegration(uploadHandler);
        api.root.addResource('upload').addMethod('POST', uploadIntegration);
        const resultsResource = api.root.addResource('results');
        const documentResource = resultsResource.addResource('{documentId}');
        const resultsIntegration = new apigateway.LambdaIntegration(resultsRetriever);
        documentResource.addMethod('GET', resultsIntegration);
        // Outputs
        new cdk.CfnOutput(this, 'ApiUrl', {
            value: api.url,
            description: 'API Gateway URL'
        });
        new cdk.CfnOutput(this, 'BucketName', {
            value: documentBucket.bucketName,
            description: 'S3 Bucket Name'
        });
        new cdk.CfnOutput(this, 'TableName', {
            value: resultsTable.tableName,
            description: 'DynamoDB Table Name'
        });
    }
}
exports.IdpApplication100420251255Stack = IdpApplication100420251255Stack;
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiaWRwLWFwcGxpY2F0aW9uLTEwMDQyMDI1MTI1NS1zdGFjay5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbImlkcC1hcHBsaWNhdGlvbi0xMDA0MjAyNTEyNTUtc3RhY2sudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7QUFBQSxpREFBbUM7QUFFbkMsdURBQXlDO0FBQ3pDLG1FQUFxRDtBQUNyRCwrREFBaUQ7QUFDakQsdUVBQXlEO0FBQ3pELHlEQUEyQztBQUMzQyxzRUFBd0Q7QUFHeEQsTUFBYSwrQkFBZ0MsU0FBUSxHQUFHLENBQUMsS0FBSztJQUM1RCxZQUFZLEtBQWdCLEVBQUUsRUFBVSxFQUFFLEtBQXNCO1FBQzlELEtBQUssQ0FBQyxLQUFLLEVBQUUsRUFBRSxFQUFFLEtBQUssQ0FBQyxDQUFDO1FBRXhCLGdEQUFnRDtRQUNoRCxNQUFNLFlBQVksR0FBRyxJQUFJLFFBQVEsQ0FBQyxLQUFLLENBQUMsSUFBSSxFQUFFLDBCQUEwQixFQUFFO1lBQ3hFLFNBQVMsRUFBRSwwQkFBMEI7WUFDckMsWUFBWSxFQUFFLEVBQUUsSUFBSSxFQUFFLFlBQVksRUFBRSxJQUFJLEVBQUUsUUFBUSxDQUFDLGFBQWEsQ0FBQyxNQUFNLEVBQUU7WUFDekUsV0FBVyxFQUFFLFFBQVEsQ0FBQyxXQUFXLENBQUMsV0FBVztZQUM3QyxZQUFZLEVBQUUsQ0FBQztZQUNmLGFBQWEsRUFBRSxDQUFDO1lBQ2hCLE1BQU0sRUFBRSxRQUFRLENBQUMsY0FBYyxDQUFDLGtCQUFrQjtZQUNsRCxhQUFhLEVBQUUsR0FBRyxDQUFDLGFBQWEsQ0FBQyxPQUFPO1NBQ3pDLENBQUMsQ0FBQztRQUVILGlDQUFpQztRQUNqQyxNQUFNLGNBQWMsR0FBRyxJQUFJLEVBQUUsQ0FBQyxNQUFNLENBQUMsSUFBSSxFQUFFLDRCQUE0QixFQUFFO1lBQ3ZFLFVBQVUsRUFBRSw4QkFBOEIsSUFBSSxDQUFDLE9BQU8sRUFBRTtZQUN4RCxJQUFJLEVBQUUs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Q0FDRjtBQWxrQkQsMEVBa2tCQyIsInNvdXJjZXNDb250ZW50IjpbImltcG9ydCAqIGFzIGNkayBmcm9tICdhd3MtY2RrLWxpYic7XG5pbXBvcnQgeyBDb25zdHJ1Y3QgfSBmcm9tICdjb25zdHJ1Y3RzJztcbmltcG9ydCAqIGFzIHMzIGZyb20gJ2F3cy1jZGstbGliL2F3cy1zMyc7XG5pbXBvcnQgKiBhcyBkeW5hbW9kYiBmcm9tICdhd3MtY2RrLWxpYi9hd3MtZHluYW1vZGInO1xuaW1wb3J0ICogYXMgbGFtYmRhIGZyb20gJ2F3cy1jZGstbGliL2F3cy1sYW1iZGEnO1xuaW1wb3J0ICogYXMgYXBpZ2F0ZXdheSBmcm9tICdhd3MtY2RrLWxpYi9hd3MtYXBpZ2F0ZXdheSc7XG5pbXBvcnQgKiBhcyBpYW0gZnJvbSAnYXdzLWNkay1saWIvYXdzLWlhbSc7XG5pbXBvcnQgKiBhcyBzM24gZnJvbSAnYXdzLWNkay1saWIvYXdzLXMzLW5vdGlmaWNhdGlvbnMnO1xuaW1wb3J0ICogYXMgcGF0aCBmcm9tICdwYXRoJztcblxuZXhwb3J0IGNsYXNzIElkcEFwcGxpY2F0aW9uMTAwNDIwMjUxMjU1U3RhY2sgZXh0ZW5kcyBjZGsuU3RhY2sge1xuICBjb25zdHJ1Y3RvcihzY29wZTogQ29uc3RydWN0LCBpZDogc3RyaW5nLCBwcm9wcz86IGNkay5TdGFja1Byb3BzKSB7XG4gICAgc3VwZXIoc2NvcGUsIGlkLCBwcm9wcyk7XG5cbiAgICAvLyBEeW5hbW9EQiBUYWJsZSBmb3Igc3RvcmluZyBwcm9jZXNzaW5nIHJlc3VsdHNcbiAgICBjb25zdCByZXN1bHRzVGFibGUgPSBuZXcgZHluYW1vZGIuVGFibGUodGhpcywgJ1Jlc3VsdHNUYWJsZTEwMDQyMDI1MTI1NScsIHtcbiAgICAgIHRhYmxlTmFtZTogJ2lkcC1yZXN1bHRzLTEwMDQyMDI1MTI1NScsXG4gICAgICBwYXJ0aXRpb25LZXk6IHsgbmFtZTogJ2RvY3VtZW50SWQnLCB0eXBlOiBkeW5hbW9kYi5BdHRyaWJ1dGVUeXBlLlNUUklORyB9LFxuICAgICAgYmlsbGluZ01vZGU6IGR5bmFtb2RiLkJpbGxpbmdNb2RlLlBST1ZJU0lPTkVELFxuICAgICAgcmVhZENhcGFjaXR5OiA1LFxuICAgICAgd3JpdGVDYXBhY2l0eTogNSxcbiAgICAgIHN0cmVhbTogZHluYW1vZGIuU3RyZWFtVmlld1R5cGUuTkVXX0FORF9PTERfSU1BR0VTLFxuICAgICAgcmVtb3ZhbFBvbGljeTogY2RrLlJlbW92YWxQb2xpY3kuREVTVFJPWVxuICAgIH0pO1xuXG4gICAgLy8gUzMgQnVja2V0IGZvciBkb2N1bWVudCBzdG9yYWdlXG4gICAgY29uc3QgZG9jdW1lbnRCdWNrZXQgPSBuZXcgczMuQnVja2V0KHRoaXMsICdEb2N1bWVudEJ1Y2tldDEwMDQyMDI1MTI1NScsIHtcbiAgICAgIGJ1Y2tldE5hbWU6IGBpZHAtZG9jdW1lbnRzLTEwMDQyMDI1MTI1NS0ke3RoaXMuYWNjb3VudH1gLFxuICAgICAgY29yczogW3tcbiAgICAgICAgYWxsb3dlZE1ldGhvZHM6IFtzMy5IdHRwTWV0aG9kcy5HRVQsIHMzLkh0dHBNZXRob2RzLlBPU1QsIHMzLkh0dHBNZXRob2RzLlBVVF0sXG4gICAgICAgIGFsbG93ZWRPcmlnaW5zOiBbJyonXSxcbiAgICAgICAgYWxsb3dlZEhlYWRlcnM6IFsnKiddLFxuICAgICAgfV0sXG4gICAgICByZW1vdmFsUG9saWN5OiBjZGsuUmVtb3ZhbFBvbGljeS5ERVNUUk9ZLFxuICAgICAgYXV0b0RlbGV0ZU9iamVjdHM6IHRydWVcbiAgICB9KTtcblxuICAgIC8vIElBTSBSb2xlIGZvciBMYW1iZGEgZnVuY3Rpb25zXG4gICAgY29uc3QgbGFtYmRhUm9sZSA9IG5ldyBpYW0uUm9sZSh0aGlzLCAnTGFtYmRhUm9sZTEwMDQyMDI1MTI1NScsIHtcbiAgICAgIGFzc3VtZWRCeTogbmV3IGlhbS5TZXJ2aWNlUHJpbmNpcGFsKCdsYW1iZGEuYW1hem9uYXdzLmNvbScpLFxuICAgICAgbWFuYWdlZFBvbGljaWVzOiBbXG4gICAgICAgIGlhbS5NYW5hZ2VkUG9saWN5LmZyb21Bd3NNYW5hZ2VkUG9saWN5TmFtZSgnc2VydmljZS1yb2xlL0FXU0xhbWJkYUJhc2ljRXhlY3V0aW9uUm9sZScpXG4gICAgICBdLFxuICAgICAgaW5saW5lUG9saWNpZXM6IHtcbiAgICAgICAgQmVkcm9ja0FjY2VzczogbmV3IGlhbS5Qb2xpY3lEb2N1bWVudCh7XG4gICAgICAgICAgc3RhdGVtZW50czogW1xuICAgICAgICAgICAgbmV3IGlhbS5Qb2xpY3lTdGF0ZW1lbnQoe1xuICAgICAgICAgICAgICBlZmZlY3Q6IGlhbS5FZmZlY3QuQUxMT1csXG4gICAgICAgICAgICAgIGFjdGlvbnM6IFtcbiAgICAgICAgICAgICAgICAnYmVkcm9jazpJbnZva2VNb2RlbCcsXG4gICAgICAgICAgICAgICAgJ2JlZHJvY2s6SW52b2tlTW9kZWxXaXRoUmVzcG9uc2VTdHJlYW0nXG4gICAgICAgICAgICAgIF0sXG4gICAgICAgICAgICAgIHJlc291cmNlczogW1xuICAgICAgICAgICAgICAgICdhcm46YXdzOmJlZHJvY2s6KjoqOmluZmVyZW5jZS1wcm9maWxlL2dsb2JhbC5hbnRocm9waWMuY2xhdWRlLXNvbm5ldC00LTIwMjUwNTE0LXYxOjAnLFxuICAgICAgICAgICAgICAgICdhcm46YXdzOmJlZHJvY2s6Kjo6Zm91bmRhdGlvbi1tb2RlbC9hbnRocm9waWMuY2xhdWRlLXNvbm5ldC00LTIwMjUwNTE0LXYxOjAnXG4gICAgICAgICAgICAgIF1cbiAgICAgICAgICAgIH0pXG4gICAgICAgICAgXVxuICAgICAgICB9KSxcbiAgICAgICAgVGV4dHJhY3RBY2Nlc3M6IG5ldyBpYW0uUG9saWN5RG9jdW1lbnQoe1xuICAgICAgICAgIHN0YXRlbWVudHM6IFtcbiAgICAgICAgICAgIG5ldyBpYW0uUG9saWN5U3RhdGVtZW50KHtcbiAgICAgICAgICAgICAgZWZmZWN0OiBpYW0uRWZmZWN0LkFMTE9XLFxuICAgICAgICAgICAgICBhY3Rpb25zOiBbXG4gICAgICAgICAgICAgICAgJ3RleHRyYWN0OkRldGVjdERvY3VtZW50VGV4dCcsXG4gICAgICAgICAgICAgICAgJ3RleHRyYWN0OkFuYWx5emVEb2N1bWVudCdcbiAgICAgICAgICAgICAgXSxcbiAgICAgICAgICAgICAgcmVzb3VyY2VzOiBbJyonXVxuICAgICAgICAgICAgfSlcbiAgICAgICAgICBdXG4gICAgICAgIH0pLFxuICAgICAgICBTM0FjY2VzczogbmV3IGlhbS5Qb2xpY3lEb2N1bWVudCh7XG4gICAgICAgICAgc3RhdGVtZW50czogW1xuICAgICAgICAgICAgbmV3IGlhbS5Qb2xpY3lTdGF0ZW1lbnQoe1xuICAgICAgICAgICAgICBlZmZlY3Q6IGlhbS5FZmZlY3QuQUxMT1csXG4gICAgICAgICAgICAgIGFjdGlvbnM6IFsnczM6R2V0T2JqZWN0JywgJ3MzOlB1dE9iamVjdCddLFxuICAgICAgICAgICAgICByZXNvdXJjZXM6IFtkb2N1bWVudEJ1Y2tldC5idWNrZXRBcm4gKyAnLyonXVxuICAgICAgICAgICAgfSlcbiAgICAgICAgICBdXG4gICAgICAgIH0pLFxuICAgICAgICBEeW5hbW9EQkFjY2VzczogbmV3IGlhbS5Qb2xpY3lEb2N1bWVudCh7XG4gICAgICAgICAgc3RhdGVtZW50czogW1xuICAgICAgICAgICAgbmV3IGlhbS5Qb2xpY3lTdGF0ZW1lbnQoe1xuICAgICAgICAgICAgICBlZmZlY3Q6IGlhbS5FZmZlY3QuQUxMT1csXG4gICAgICAgICAgICAgIGFjdGlvbnM6IFtcbiAgICAgICAgICAgICAgICAnZHluYW1vZGI6UHV0SXRlbScsXG4gICAgICAgICAgICAgICAgJ2R5bmFtb2RiOkdldEl0ZW0nLFxuICAgICAgICAgICAgICAgICdkeW5hbW9kYjpVcGRhdGVJdGVtJyxcbiAgICAgICAgICAgICAgICAnZHluYW1vZGI6UXVlcnknLFxuICAgICAgICAgICAgICAgICdkeW5hbW9kYjpTY2FuJyxcbiAgICAgICAgICAgICAgICAnZHluYW1vZGI6RGVzY3JpYmVTdHJlYW0nLFxuICAgICAgICAgICAgICAgICdkeW5hbW9kYjpHZXRSZWNvcmRzJyxcbiAgICAgICAgICAgICAgICAnZHluYW1vZGI6R2V0U2hhcmRJdGVyYXRvcicsXG4gICAgICAgICAgICAgICAgJ2R5bmFtb2RiOkxpc3RTdHJlYW1zJ1xuICAgICAgICAgICAgICBdLFxuICAgICAgICAgICAgICByZXNvdXJjZXM6IFtcbiAgICAgICAgICAgICAgICByZXN1bHRzVGFibGUudGFibGVBcm4sXG4gICAgICAgICAgICAgICAgcmVzdWx0c1RhYmxlLnRhYmxlQXJuICsgJy9zdHJlYW0vKidcbiAgICAgICAgICAgICAgXVxuICAgICAgICAgICAgfSlcbiAgICAgICAgICBdXG4gICAgICAgIH0pXG4gICAgICB9XG4gICAgfSk7XG5cbiAgICAvLyBVcGxvYWQgSGFuZGxlciBMYW1iZGFcbiAgICBjb25zdCB1cGxvYWRIYW5kbGVyID0gbmV3IGxhbWJkYS5GdW5jdGlvbih0aGlzLCAnVXBsb2FkSGFuZGxlcjEwMDQyMDI1MTI1NScsIHtcbiAgICAgIGZ1bmN0aW9uTmFtZTogJ2lkcC11cGxvYWQtaGFuZGxlci0xMDA0MjAyNTEyNTUnLFxuICAgICAgcnVudGltZTogbGFtYmRhLlJ1bnRpbWUuTk9ERUpTXzE4X1gsXG4gICAgICBoYW5kbGVyOiAnaW5kZXguaGFuZGxlcicsXG4gICAgICBjb2RlOiBsYW1iZGEuQ29kZS5mcm9tSW5saW5lKGBcbiAgICAgICAgY29uc3QgeyBTM0NsaWVudCwgUHV0T2JqZWN0Q29tbWFuZCB9ID0gcmVxdWlyZSgnQGF3cy1zZGsvY2xpZW50LXMzJyk7XG4gICAgICAgIGNvbnN0IHsgZ2V0U2lnbmVkVXJsIH0gPSByZXF1aXJlKCdAYXdzLXNkay9zMy1yZXF1ZXN0LXByZXNpZ25lcicpO1xuICAgICAgICBjb25zdCB7IER5bmFtb0RCQ2xpZW50IH0gPSByZXF1aXJlKCdAYXdzLXNkay9jbGllbnQtZHluYW1vZGInKTtcbiAgICAgICAgY29uc3QgeyBEeW5hbW9EQkRvY3VtZW50Q2xpZW50LCBQdXRDb21tYW5kIH0gPSByZXF1aXJlKCdAYXdzLXNkay9saWItZHluYW1vZGInKTtcbiAgICAgICAgY29uc3QgeyByYW5kb21VVUlEIH0gPSByZXF1aXJlKCdjcnlwdG8nKTtcblxuICAgICAgICBjb25zdCBzM0NsaWVudCA9IG5ldyBTM0NsaWVudCh7IHJlZ2lvbjogcHJvY2Vzcy5lbnYuQVdTX1JFR0lPTiB9KTtcbiAgICAgICAgY29uc3QgZHluYW1vQ2xpZW50ID0gbmV3IER5bmFtb0RCQ2xpZW50KHsgcmVnaW9uOiBwcm9jZXNzLmVudi5BV1NfUkVHSU9OIH0pO1xuICAgICAgICBjb25zdCBkb2NDbGllbnQgPSBEeW5hbW9EQkRvY3VtZW50Q2xpZW50LmZyb20oZHluYW1vQ2xpZW50KTtcblxuICAgICAgICBleHBvcnRzLmhhbmRsZXIgPSBhc3luYyAoZXZlbnQpID0+IHtcbiAgICAgICAgICBjb25zdCBoZWFkZXJzID0ge1xuICAgICAgICAgICAgJ0FjY2Vzcy1Db250cm9sLUFsbG93LU9yaWdpbic6ICcqJyxcbiAgICAgICAgICAgICdBY2Nlc3MtQ29udHJvbC1BbGxvdy1IZWFkZXJzJzogJ0NvbnRlbnQtVHlwZScsXG4gICAgICAgICAgICAnQWNjZXNzLUNvbnRyb2wtQWxsb3ctTWV0aG9kcyc6ICdPUFRJT05TLFBPU1QsR0VUJ1xuICAgICAgICAgIH07XG5cbiAgICAgICAgICBpZiAoZXZlbnQuaHR0cE1ldGhvZCA9PT0gJ09QVElPTlMnKSB7XG4gICAgICAgICAgICByZXR1cm4geyBzdGF0dXNDb2RlOiAyMDAsIGhlYWRlcnMgfTtcbiAgICAgICAgICB9XG5cbiAgICAgICAgICB0cnkge1xuICAgICAgICAgICAgY29uc3QgYm9keSA9IEpTT04ucGFyc2UoZXZlbnQuYm9keSk7XG4gICAgICAgICAgICBjb25zdCB7IGZpbGVOYW1lLCBmaWxlVHlwZSB9ID0gYm9keTtcbiAgICAgICAgICAgIFxuICAgICAgICAgICAgY29uc3QgZG9jdW1lbnRJZCA9IHJhbmRvbVVVSUQoKTtcbiAgICAgICAgICAgIGNvbnN0IHMzS2V5ID0gXFxgZG9jdW1lbnRzL1xcJHtkb2N1bWVudElkfS9cXCR7ZmlsZU5hbWV9XFxgO1xuICAgICAgICAgICAgXG4gICAgICAgICAgICAvLyBHZW5lcmF0ZSBwcmUtc2lnbmVkIFVSTFxuICAgICAgICAgICAgY29uc3QgY29tbWFuZCA9IG5ldyBQdXRPYmplY3RDb21tYW5kKHtcbiAgICAgICAgICAgICAgQnVja2V0OiBwcm9jZXNzLmVudi5CVUNLRVRfTkFNRSxcbiAgICAgICAgICAgICAgS2V5OiBzM0tleSxcbiAgICAgICAgICAgICAgQ29udGVudFR5cGU6IGZpbGVUeXBlXG4gICAgICAgICAgICB9KTtcbiAgICAgICAgICAgIFxuICAgICAgICAgICAgY29uc3QgdXBsb2FkVXJsID0gYXdhaXQgZ2V0U2lnbmVkVXJsKHMzQ2xpZW50LCBjb21tYW5kLCB7IGV4cGlyZXNJbjogMzAwIH0pO1xuICAgICAgICAgICAgXG4gICAgICAgICAgICAvLyBJbml0aWFsaXplIGRvY3VtZW50IHJlY29yZFxuICAgICAgICAgICAgYXdhaXQgZG9jQ2xpZW50LnNlbmQobmV3IFB1dENvbW1hbmQoe1xuICAgICAgICAgICAgICBUYWJsZU5hbWU6IHByb2Nlc3MuZW52LlRBQkxFX05BTUUsXG4gICAgICAgICAgICAgIEl0ZW06IHtcbiAgICAgICAgICAgICAgICBkb2N1bWVudElkLFxuICAgICAgICAgICAgICAgIGZpbGVOYW1lLFxuICAgICAgICAgICAgICAgIHMzS2V5LFxuICAgICAgICAgICAgICAgIHVwbG9hZFRpbWVzdGFtcDogRGF0ZS5ub3coKSxcbiAgICAgICAgICAgICAgICBwcm9jZXNzaW5nU3RhdHVzOiAnVVBMT0FERUQnXG4gICAgICAgICAgICAgIH1cbiAgICAgICAgICAgIH0pKTtcbiAgICAgICAgICAgIFxuICAgICAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICAgICAgc3RhdHVzQ29kZTogMjAwLFxuICAgICAgICAgICAgICBoZWFkZXJzLFxuICAgICAgICAgICAgICBib2R5OiBKU09OLnN0cmluZ2lmeSh7IHVwbG9hZFVybCwgZG9jdW1lbnRJZCB9KVxuICAgICAgICAgICAgfTtcbiAgICAgICAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgICAgICAgY29uc29sZS5lcnJvcignRXJyb3I6JywgZXJyb3IpO1xuICAgICAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICAgICAgc3RhdHVzQ29kZTogNTAwLFxuICAgICAgICAgICAgICBoZWFkZXJzLFxuICAgICAgICAgICAgICBib2R5OiBKU09OLnN0cmluZ2lmeSh7IGVycm9yOiBlcnJvci5tZXNzYWdlIH0pXG4gICAgICAgICAgICB9O1xuICAgICAgICAgIH1cbiAgICAgICAgfTtcbiAgICAgIGApLFxuICAgICAgZW52aXJvbm1lbnQ6IHtcbiAgICAgICAgQlVDS0VUX05BTUU6IGRvY3VtZW50QnVja2V0LmJ1Y2tldE5hbWUsXG4gICAgICAgIFRBQkxFX05BTUU6IHJlc3VsdHNUYWJsZS50YWJsZU5hbWVcbiAgICAgIH0sXG4gICAgICByb2xlOiBsYW1iZGFSb2xlXG4gICAgfSk7XG5cbiAgICAvLyBPQ1IgUHJvY2Vzc29yIExhbWJkYVxuICAgIGNvbnN0IG9jclByb2Nlc3NvciA9IG5ldyBsYW1iZGEuRnVuY3Rpb24odGhpcywgJ09jclByb2Nlc3NvcjEwMDQyMDI1MTI1NScsIHtcbiAgICAgIGZ1bmN0aW9uTmFtZTogJ2lkcC1vY3ItcHJvY2Vzc29yLTEwMDQyMDI1MTI1NScsXG4gICAgICBydW50aW1lOiBsYW1iZGEuUnVudGltZS5OT0RFSlNfMThfWCxcbiAgICAgIGhhbmRsZXI6ICdpbmRleC5oYW5kbGVyJyxcbiAgICAgIHRpbWVvdXQ6IGNkay5EdXJhdGlvbi5taW51dGVzKDUpLFxuICAgICAgY29kZTogbGFtYmRhLkNvZGUuZnJvbUlubGluZShgXG4gICAgICAgIGNvbnN0IHsgVGV4dHJhY3RDbGllbnQsIEFuYWx5emVEb2N1bWVudENvbW1hbmQgfSA9IHJlcXVpcmUoJ0Bhd3Mtc2RrL2NsaWVudC10ZXh0cmFjdCcpO1xuICAgICAgICBjb25zdCB7IER5bmFtb0RCQ2xpZW50IH0gPSByZXF1aXJlKCdAYXdzLXNkay9jbGllbnQtZHluYW1vZGInKTtcbiAgICAgICAgY29uc3QgeyBEeW5hbW9EQkRvY3VtZW50Q2xpZW50LCBVcGRhdGVDb21tYW5kIH0gPSByZXF1aXJlKCdAYXdzLXNkay9saWItZHluYW1vZGInKTtcblxuICAgICAgICBjb25zdCB0ZXh0cmFjdENsaWVudCA9IG5ldyBUZXh0cmFjdENsaWVudCh7IHJlZ2lvbjogcHJvY2Vzcy5lbnYuQVdTX1JFR0lPTiB9KTtcbiAgICAgICAgY29uc3QgZHluYW1vQ2xpZW50ID0gbmV3IER5bmFtb0RCQ2xpZW50KHsgcmVnaW9uOiBwcm9jZXNzLmVudi5BV1NfUkVHSU9OIH0pO1xuICAgICAgICBjb25zdCBkb2NDbGllbnQgPSBEeW5hbW9EQkRvY3VtZW50Q2xpZW50LmZyb20oZHluYW1vQ2xpZW50KTtcblxuICAgICAgICBleHBvcnRzLmhhbmRsZXIgPSBhc3luYyAoZXZlbnQpID0+IHtcbiAgICAgICAgICBmb3IgKGNvbnN0IHJlY29yZCBvZiBldmVudC5SZWNvcmRzKSB7XG4gICAgICAgICAgICBpZiAocmVjb3JkLmV2ZW50TmFtZS5zdGFydHNXaXRoKCdPYmplY3RDcmVhdGVkJykpIHtcbiAgICAgICAgICAgICAgY29uc3QgYnVja2V0TmFtZSA9IHJlY29yZC5zMy5idWNrZXQubmFtZTtcbiAgICAgICAgICAgICAgY29uc3Qgb2JqZWN0S2V5ID0gZGVjb2RlVVJJQ29tcG9uZW50KHJlY29yZC5zMy5vYmplY3Qua2V5LnJlcGxhY2UoL1xcXFwrL2csICcgJykpO1xuICAgICAgICAgICAgICBcbiAgICAgICAgICAgICAgdHJ5IHtcbiAgICAgICAgICAgICAgICAvLyBFeHRyYWN0IGRvY3VtZW50IElEIGZyb20gUzMga2V5XG4gICAgICAgICAgICAgICAgY29uc3QgZG9jdW1lbnRJZCA9IG9iamVjdEtleS5zcGxpdCgnLycpWzFdO1xuICAgICAgICAgICAgICAgIFxuICAgICAgICAgICAgICAgIC8vIFBlcmZvcm0gT0NSIHVzaW5nIFRleHRyYWN0XG4gICAgICAgICAgICAgICAgY29uc3QgY29tbWFuZCA9IG5ldyBBbmFseXplRG9jdW1lbnRDb21tYW5kKHtcbiAgICAgICAgICAgICAgICAgIERvY3VtZW50OiB7XG4gICAgICAgICAgICAgICAgICAgIFMzT2JqZWN0OiB7XG4gICAgICAgICAgICAgICAgICAgICAgQnVja2V0OiBidWNrZXROYW1lLFxuICAgICAgICAgICAgICAgICAgICAgIE5hbWU6IG9iamVjdEtleVxuICAgICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgICAgICAgRmVhdHVyZVR5cGVzOiBbJ0ZPUk1TJywgJ1RBQkxFUyddXG4gICAgICAgICAgICAgICAgfSk7XG4gICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgY29uc3QgdGV4dHJhY3RSZXN1bHQgPSBhd2FpdCB0ZXh0cmFjdENsaWVudC5zZW5kKGNvbW1hbmQpO1xuICAgICAgICAgICAgICAgIFxuICAgICAgICAgICAgICAgIC8vIFByb2Nlc3MgT0NSIHJlc3VsdHMgaW50byBrZXktdmFsdWUgcGFpcnNcbiAgICAgICAgICAgICAgICBjb25zdCBrZXlWYWx1ZVBhaXJzID0ge307XG4gICAgICAgICAgICAgICAgY29uc3QgZXh0cmFjdGVkVGV4dCA9IHRleHRyYWN0UmVzdWx0LkJsb2Nrc1xuICAgICAgICAgICAgICAgICAgLmZpbHRlcihibG9jayA9PiBibG9jay5CbG9ja1R5cGUgPT09ICdMSU5FJylcbiAgICAgICAgICAgICAgICAgIC5tYXAoYmxvY2sgPT4gYmxvY2suVGV4dClcbiAgICAgICAgICAgICAgICAgIC5qb2luKCdcXFxcbicpO1xuICAgICAgICAgICAgICAgIFxuICAgICAgICAgICAgICAgIC8vIEV4dHJhY3Qga2V5LXZhbHVlIHBhaXJzIGZyb20gRk9STSBibG9ja3NcbiAgICAgICAgICAgICAgICBjb25zdCBrZXlCbG9ja3MgPSB0ZXh0cmFjdFJlc3VsdC5CbG9ja3MuZmlsdGVyKGJsb2NrID0+IGJsb2NrLkJsb2NrVHlwZSA9PT0gJ0tFWV9WQUxVRV9TRVQnICYmIGJsb2NrLkVudGl0eVR5cGVzPy5pbmNsdWRlcygnS0VZJykpO1xuICAgICAgICAgICAgICAgIGNvbnN0IHZhbHVlQmxvY2tzID0gdGV4dHJhY3RSZXN1bHQuQmxvY2tzLmZpbHRlcihibG9jayA9PiBibG9jay5CbG9ja1R5cGUgPT09ICdLRVlfVkFMVUVfU0VUJyAmJiBibG9jay5FbnRpdHlUeXBlcz8uaW5jbHVkZXMoJ1ZBTFVFJykpO1xuICAgICAgICAgICAgICAgIFxuICAgICAgICAgICAgICAgIGtleUJsb2Nrcy5mb3JFYWNoKGtleUJsb2NrID0+IHtcbiAgICAgICAgICAgICAgICAgIGNvbnN0IGtleVRleHQgPSBnZXRUZXh0RnJvbUJsb2NrKGtleUJsb2NrLCB0ZXh0cmFjdFJlc3VsdC5CbG9ja3MpO1xuICAgICAgICAgICAgICAgICAgY29uc3QgdmFsdWVSZWxhdGlvbnNoaXAgPSBrZXlCbG9jay5SZWxhdGlvbnNoaXBzPy5maW5kKHJlbCA9PiByZWwuVHlwZSA9PT0gJ1ZBTFVFJyk7XG4gICAgICAgICAgICAgICAgICBpZiAodmFsdWVSZWxhdGlvbnNoaXApIHtcbiAgICAgICAgICAgICAgICAgICAgY29uc3QgdmFsdWVCbG9jayA9IHZhbHVlQmxvY2tzLmZpbmQodmIgPT4gdmIuSWQgPT09IHZhbHVlUmVsYXRpb25zaGlwLklkc1swXSk7XG4gICAgICAgICAgICAgICAgICAgIGlmICh2YWx1ZUJsb2NrKSB7XG4gICAgICAgICAgICAgICAgICAgICAgY29uc3QgdmFsdWVUZXh0ID0gZ2V0VGV4dEZyb21CbG9jayh2YWx1ZUJsb2NrLCB0ZXh0cmFjdFJlc3VsdC5CbG9ja3MpO1xuICAgICAgICAgICAgICAgICAgICAgIGtleVZhbHVlUGFpcnNba2V5VGV4dF0gPSB2YWx1ZVRleHQ7XG4gICAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICB9KTtcbiAgICAgICAgICAgICAgICBcbiAgICAgICAgICAgICAgICAvLyBVcGRhdGUgRHluYW1vREIgd2l0aCBPQ1IgcmVzdWx0c1xuICAgICAgICAgICAgICAgIGF3YWl0IGRvY0NsaWVudC5zZW5kKG5ldyBVcGRhdGVDb21tYW5kKHtcbiAgICAgICAgICAgICAgICAgIFRhYmxlTmFtZTogcHJvY2Vzcy5lbnYuVEFCTEVfTkFNRSxcbiAgICAgICAgICAgICAgICAgIEtleTogeyBkb2N1bWVudElkIH0sXG4gICAgICAgICAgICAgICAgICBVcGRhdGVFeHByZXNzaW9uOiAnU0VUIG9jclJlc3VsdHMgPSA6b2NyLCBwcm9jZXNzaW5nU3RhdHVzID0gOnN0YXR1cycsXG4gICAgICAgICAgICAgICAgICBFeHByZXNzaW9uQXR0cmlidXRlVmFsdWVzOiB7XG4gICAgICAgICAgICAgICAgICAgICc6b2NyJzoge1xuICAgICAgICAgICAgICAgICAgICAgIGV4dHJhY3RlZFRleHQsXG4gICAgICAgICAgICAgICAgICAgICAga2V5VmFsdWVQYWlyc1xuICAgICAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgICAgICAgICAnOnN0YXR1cyc6ICdPQ1JfQ09NUExFVEUnXG4gICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgfSkpO1xuICAgICAgICAgICAgICAgIFxuICAgICAgICAgICAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgICAgICAgICAgIGNvbnNvbGUuZXJyb3IoJ09DUiBwcm9jZXNzaW5nIGVycm9yOicsIGVycm9yKTtcbiAgICAgICAgICAgICAgICBhd2FpdCBkb2NDbGllbnQuc2VuZChuZXcgVXBkYXRlQ29tbWFuZCh7XG4gICAgICAgICAgICAgICAgICBUYWJsZU5hbWU6IHByb2Nlc3MuZW52LlRBQkxFX05BTUUsXG4gICAgICAgICAgICAgICAgICBLZXk6IHsgZG9jdW1lbnRJZDogb2JqZWN0S2V5LnNwbGl0KCcvJylbMV0gfSxcbiAgICAgICAgICAgICAgICAgIFVwZGF0ZUV4cHJlc3Npb246ICdTRVQgcHJvY2Vzc2luZ1N0YXR1cyA9IDpzdGF0dXMsIGVycm9ycyA9IGxpc3RfYXBwZW5kKGlmX25vdF9leGlzdHMoZXJyb3JzLCA6ZW1wdHlfbGlzdCksIDplcnJvciknLFxuICAgICAgICAgICAgICAgICAgRXhwcmVzc2lvbkF0dHJpYnV0ZVZhbHVlczoge1xuICAgICAgICAgICAgICAgICAgICAnOnN0YXR1cyc6ICdFUlJPUicsXG4gICAgICAgICAgICAgICAgICAgICc6ZXJyb3InOiBbZXJyb3IubWVzc2FnZV0sXG4gICAgICAgICAgICAgICAgICAgICc6ZW1wdHlfbGlzdCc6IFtdXG4gICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgfSkpO1xuICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9XG4gICAgICAgICAgfVxuICAgICAgICB9O1xuICAgICAgICBcbiAgICAgICAgZnVuY3Rpb24gZ2V0VGV4dEZyb21CbG9jayhibG9jaywgYWxsQmxvY2tzKSB7XG4gICAgICAgICAgaWYgKGJsb2NrLlJlbGF0aW9uc2hpcHMpIHtcbiAgICAgICAgICAgIGNvbnN0IGNoaWxkUmVsYXRpb25zaGlwID0gYmxvY2suUmVsYXRpb25zaGlwcy5maW5kKHJlbCA9PiByZWwuVHlwZSA9PT0gJ0NISUxEJyk7XG4gICAgICAgICAgICBpZiAoY2hpbGRSZWxhdGlvbnNoaXApIHtcbiAgICAgICAgICAgICAgcmV0dXJuIGNoaWxkUmVsYXRpb25zaGlwLklkc1xuICAgICAgICAgICAgICAgIC5tYXAoaWQgPT4gYWxsQmxvY2tzLmZpbmQoYiA9PiBiLklkID09PSBpZCkpXG4gICAgICAgICAgICAgICAgLmZpbHRlcihiID0+IGIgJiYgYi5CbG9ja1R5cGUgPT09ICdXT1JEJylcbiAgICAgICAgICAgICAgICAubWFwKGIgPT4gYi5UZXh0KVxuICAgICAgICAgICAgICAgIC5qb2luKCcgJyk7XG4gICAgICAgICAgICB9XG4gICAgICAgICAgfVxuICAgICAgICAgIHJldHVybiBibG9jay5UZXh0IHx8ICcnO1xuICAgICAgICB9XG4gICAgICBgKSxcbiAgICAgIGVudmlyb25tZW50OiB7XG4gICAgICAgIFRBQkxFX05BTUU6IHJlc3VsdHNUYWJsZS50YWJsZU5hbWVcbiAgICAgIH0sXG4gICAgICByb2xlOiBsYW1iZGFSb2xlXG4gICAgfSk7XG5cbiAgICAvLyBDbGFzc2lmaWNhdGlvbiBQcm9jZXNzb3IgTGFtYmRhXG4gICAgY29uc3QgY2xhc3NpZmljYXRpb25Qcm9jZXNzb3IgPSBuZXcgbGFtYmRhLkZ1bmN0aW9uKHRoaXMsICdDbGFzc2lmaWNhdGlvblByb2Nlc3NvcjEwMDQyMDI1MTI1NScsIHtcbiAgICAgIGZ1bmN0aW9uTmFtZTogJ2lkcC1jbGFzc2lmaWNhdGlvbi1wcm9jZXNzb3ItMTAwNDIwMjUxMjU1JyxcbiAgICAgIHJ1bnRpbWU6IGxhbWJkYS5SdW50aW1lLk5PREVKU18xOF9YLFxuICAgICAgaGFuZGxlcjogJ2luZGV4LmhhbmRsZXInLFxuICAgICAgdGltZW91dDogY2RrLkR1cmF0aW9uLm1pbnV0ZXMoNSksXG4gICAgICBjb2RlOiBsYW1iZGEuQ29kZS5mcm9tSW5saW5lKGBcbiAgICAgICAgY29uc3QgeyBCZWRyb2NrUnVudGltZUNsaWVudCwgSW52b2tlTW9kZWxDb21tYW5kIH0gPSByZXF1aXJlKCdAYXdzLXNkay9jbGllbnQtYmVkcm9jay1ydW50aW1lJyk7XG4gICAgICAgIGNvbnN0IHsgRHluYW1vREJDbGllbnQgfSA9IHJlcXVpcmUoJ0Bhd3Mtc2RrL2NsaWVudC1keW5hbW9kYicpO1xuICAgICAgICBjb25zdCB7IER5bmFtb0RCRG9jdW1lbnRDbGllbnQsIFVwZGF0ZUNvbW1hbmQgfSA9IHJlcXVpcmUoJ0Bhd3Mtc2RrL2xpYi1keW5hbW9kYicpO1xuXG4gICAgICAgIGNvbnN0IGJlZHJvY2tDbGllbnQgPSBuZXcgQmVkcm9ja1J1bnRpbWVDbGllbnQoeyByZWdpb246IHByb2Nlc3MuZW52LkFXU19SRUdJT04gfSk7XG4gICAgICAgIGNvbnN0IGR5bmFtb0NsaWVudCA9IG5ldyBEeW5hbW9EQkNsaWVudCh7IHJlZ2lvbjogcHJvY2Vzcy5lbnYuQVdTX1JFR0lPTiB9KTtcbiAgICAgICAgY29uc3QgZG9jQ2xpZW50ID0gRHluYW1vREJEb2N1bWVudENsaWVudC5mcm9tKGR5bmFtb0NsaWVudCk7XG5cbiAgICAgICAgY29uc3QgQ0FURUdPUklFUyA9IFsnRGlldGFyeSBTdXBwbGVtZW50JywgJ1N0YXRpb25lcnknLCAnS2l0Y2hlbiBTdXBwbGllcycsICdNZWRpY2luZScsICdEcml2ZXIgTGljZW5zZScsICdJbnZvaWNlJywgJ1cyJywgJ090aGVyJ107XG5cbiAgICAgICAgZXhwb3J0cy5oYW5kbGVyID0gYXN5bmMgKGV2ZW50KSA9PiB7XG4gICAgICAgICAgZm9yIChjb25zdCByZWNvcmQgb2YgZXZlbnQuUmVjb3Jkcykge1xuICAgICAgICAgICAgaWYgKHJlY29yZC5ldmVudE5hbWUgPT09ICdJTlNFUlQnIHx8IHJlY29yZC5ldmVudE5hbWUgPT09ICdNT0RJRlknKSB7XG4gICAgICAgICAgICAgIGNvbnN0IG5ld0ltYWdlID0gcmVjb3JkLmR5bmFtb2RiLk5ld0ltYWdlO1xuICAgICAgICAgICAgICBcbiAgICAgICAgICAgICAgaWYgKG5ld0ltYWdlLnByb2Nlc3NpbmdTdGF0dXM/LlMgPT09ICdPQ1JfQ09NUExFVEUnKSB7XG4gICAgICAgICAgICAgICAgY29uc3QgZG9jdW1lbnRJZCA9IG5ld0ltYWdlLmRvY3VtZW50SWQuUztcbiAgICAgICAgICAgICAgICBjb25zdCBleHRyYWN0ZWRUZXh0ID0gbmV3SW1hZ2Uub2NyUmVzdWx0cz8uTT8uZXh0cmFjdGVkVGV4dD8uUyB8fCAnJztcbiAgICAgICAgICAgICAgICBcbiAgICAgICAgICAgICAgICB0cnkge1xuICAgICAgICAgICAgICAgICAgY29uc3QgcHJvbXB0ID0gXFxgQ2xhc3NpZnkgdGhlIGZvbGxvd2luZyBkb2N1bWVudCB0ZXh0IGludG8gb25lIG9mIHRoZXNlIGNhdGVnb3JpZXM6IFxcJHtDQVRFR09SSUVTLmpvaW4oJywgJyl9LlxuICAgICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgICBEb2N1bWVudCB0ZXh0OlxuICAgICAgICAgICAgICAgICAgXFwke2V4dHJhY3RlZFRleHR9XG4gICAgICAgICAgICAgICAgICBcbiAgICAgICAgICAgICAgICAgIFJlc3BvbmQgd2l0aCBvbmx5IHRoZSBjYXRlZ29yeSBuYW1lIGZyb20gdGhlIGxpc3QgYWJvdmUuXFxgO1xuICAgICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgICBjb25zdCBjb21tYW5kID0gbmV3IEludm9rZU1vZGVsQ29tbWFuZCh7XG4gICAgICAgICAgICAgICAgICAgIG1vZGVsSWQ6ICdnbG9iYWwuYW50aHJvcGljLmNsYXVkZS1zb25uZXQtNC0yMDI1MDUxNC12MTowJyxcbiAgICAgICAgICAgICAgICAgICAgY29udGVudFR5cGU6ICdhcHBsaWNhdGlvbi9qc29uJyxcbiAgICAgICAgICAgICAgICAgICAgYWNjZXB0OiAnYXBwbGljYXRpb24vanNvbicsXG4gICAgICAgICAgICAgICAgICAgIGJvZHk6IEpTT04uc3RyaW5naWZ5KHtcbiAgICAgICAgICAgICAgICAgICAgICBhbnRocm9waWNfdmVyc2lvbjogJ2JlZHJvY2stMjAyMy0wNS0zMScsXG4gICAgICAgICAgICAgICAgICAgICAgbWF4X3Rva2VuczogMTAwLFxuICAgICAgICAgICAgICAgICAgICAgIG1lc3NhZ2VzOiBbe1xuICAgICAgICAgICAgICAgICAgICAgICAgcm9sZTogJ3VzZXInLFxuICAgICAgICAgICAgICAgICAgICAgICAgY29udGVudDogcHJvbXB0XG4gICAgICAgICAgICAgICAgICAgICAgfV1cbiAgICAgICAgICAgICAgICAgICAgfSlcbiAgICAgICAgICAgICAgICAgIH0pO1xuICAgICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgICBjb25zdCByZXNwb25zZSA9IGF3YWl0IGJlZHJvY2tDbGllbnQuc2VuZChjb21tYW5kKTtcbiAgICAgICAgICAgICAgICAgIGNvbnN0IHJlc3BvbnNlQm9keSA9IEpTT04ucGFyc2UobmV3IFRleHREZWNvZGVyKCkuZGVjb2RlKHJlc3BvbnNlLmJvZHkpKTtcbiAgICAgICAgICAgICAgICAgIGNvbnN0IGNsYXNzaWZpY2F0aW9uID0gcmVzcG9uc2VCb2R5LmNvbnRlbnRbMF0udGV4dC50cmltKCk7XG4gICAgICAgICAgICAgICAgICBcbiAgICAgICAgICAgICAgICAgIC8vIFZhbGlkYXRlIGNsYXNzaWZpY2F0aW9uXG4gICAgICAgICAgICAgICAgICBjb25zdCB2YWxpZENhdGVnb3J5ID0gQ0FURUdPUklFUy5pbmNsdWRlcyhjbGFzc2lmaWNhdGlvbikgPyBjbGFzc2lmaWNhdGlvbiA6ICdPdGhlcic7XG4gICAgICAgICAgICAgICAgICBcbiAgICAgICAgICAgICAgICAgIGF3YWl0IGRvY0NsaWVudC5zZW5kKG5ldyBVcGRhdGVDb21tYW5kKHtcbiAgICAgICAgICAgICAgICAgICAgVGFibGVOYW1lOiBwcm9jZXNzLmVudi5UQUJMRV9OQU1FLFxuICAgICAgICAgICAgICAgICAgICBLZXk6IHsgZG9jdW1lbnRJZCB9LFxuICAgICAgICAgICAgICAgICAgICBVcGRhdGVFeHByZXNzaW9uOiAnU0VUIGNsYXNzaWZpY2F0aW9uID0gOmNsYXNzaWZpY2F0aW9uLCBwcm9jZXNzaW5nU3RhdHVzID0gOnN0YXR1cycsXG4gICAgICAgICAgICAgICAgICAgIEV4cHJlc3Npb25BdHRyaWJ1dGVWYWx1ZXM6IHtcbiAgICAgICAgICAgICAgICAgICAgICAnOmNsYXNzaWZpY2F0aW9uJzoge1xuICAgICAgICAgICAgICAgICAgICAgICAgY2F0ZWdvcnk6IHZhbGlkQ2F0ZWdvcnksXG4gICAgICAgICAgICAgICAgICAgICAgICBjb25maWRlbmNlOiAwLjhcbiAgICAgICAgICAgICAgICAgICAgICB9LFxuICAgICAgICAgICAgICAgICAgICAgICc6c3RhdHVzJzogJ0NMQVNTSUZJRUQnXG4gICAgICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICAgIH0pKTtcbiAgICAgICAgICAgICAgICAgIFxuICAgICAgICAgICAgICAgIH0gY2F0Y2ggKGVycm9yKSB7XG4gICAgICAgICAgICAgICAgICBjb25zb2xlLmVycm9yKCdDbGFzc2lmaWNhdGlvbiBlcnJvcjonLCBlcnJvcik7XG4gICAgICAgICAgICAgICAgICBhd2FpdCBkb2NDbGllbnQuc2VuZChuZXcgVXBkYXRlQ29tbWFuZCh7XG4gICAgICAgICAgICAgICAgICAgIFRhYmxlTmFtZTogcHJvY2Vzcy5lbnYuVEFCTEVfTkFNRSxcbiAgICAgICAgICAgICAgICAgICAgS2V5OiB7IGRvY3VtZW50SWQgfSxcbiAgICAgICAgICAgICAgICAgICAgVXBkYXRlRXhwcmVzc2lvbjogJ1NFVCBjbGFzc2lmaWNhdGlvbiA9IDpjbGFzc2lmaWNhdGlvbiwgcHJvY2Vzc2luZ1N0YXR1cyA9IDpzdGF0dXMsIGVycm9ycyA9IGxpc3RfYXBwZW5kKGlmX25vdF9leGlzdHMoZXJyb3JzLCA6ZW1wdHlfbGlzdCksIDplcnJvciknLFxuICAgICAgICAgICAgICAgICAgICBFeHByZXNzaW9uQXR0cmlidXRlVmFsdWVzOiB7XG4gICAgICAgICAgICAgICAgICAgICAgJzpjbGFzc2lmaWNhdGlvbic6IHsgY2F0ZWdvcnk6ICdPdGhlcicsIGNvbmZpZGVuY2U6IDAuMCB9LFxuICAgICAgICAgICAgICAgICAgICAgICc6c3RhdHVzJzogJ0NMQVNTSUZJRUQnLFxuICAgICAgICAgICAgICAgICAgICAgICc6ZXJyb3InOiBbZXJyb3IubWVzc2FnZV0sXG4gICAgICAgICAgICAgICAgICAgICAgJzplbXB0eV9saXN0JzogW11cbiAgICAgICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICAgICAgfSkpO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgfVxuICAgICAgICAgIH1cbiAgICAgICAgfTtcbiAgICAgIGApLFxuICAgICAgZW52aXJvbm1lbnQ6IHtcbiAgICAgICAgVEFCTEVfTkFNRTogcmVzdWx0c1RhYmxlLnRhYmxlTmFtZVxuICAgICAgfSxcbiAgICAgIHJvbGU6IGxhbWJkYVJvbGVcbiAgICB9KTtcblxuICAgIC8vIFN1bW1hcml6YXRpb24gUHJvY2Vzc29yIExhbWJkYVxuICAgIGNvbnN0IHN1bW1hcml6YXRpb25Qcm9jZXNzb3IgPSBuZXcgbGFtYmRhLkZ1bmN0aW9uKHRoaXMsICdTdW1tYXJpemF0aW9uUHJvY2Vzc29yMTAwNDIwMjUxMjU1Jywge1xuICAgICAgZnVuY3Rpb25OYW1lOiAnaWRwLXN1bW1hcml6YXRpb24tcHJvY2Vzc29yLTEwMDQyMDI1MTI1NScsXG4gICAgICBydW50aW1lOiBsYW1iZGEuUnVudGltZS5OT0RFSlNfMThfWCxcbiAgICAgIGhhbmRsZXI6ICdpbmRleC5oYW5kbGVyJyxcbiAgICAgIHRpbWVvdXQ6IGNkay5EdXJhdGlvbi5taW51dGVzKDUpLFxuICAgICAgY29kZTogbGFtYmRhLkNvZGUuZnJvbUlubGluZShgXG4gICAgICAgIGNvbnN0IHsgQmVkcm9ja1J1bnRpbWVDbGllbnQsIEludm9rZU1vZGVsQ29tbWFuZCB9ID0gcmVxdWlyZSgnQGF3cy1zZGsvY2xpZW50LWJlZHJvY2stcnVudGltZScpO1xuICAgICAgICBjb25zdCB7IER5bmFtb0RCQ2xpZW50IH0gPSByZXF1aXJlKCdAYXdzLXNkay9jbGllbnQtZHluYW1vZGInKTtcbiAgICAgICAgY29uc3QgeyBEeW5hbW9EQkRvY3VtZW50Q2xpZW50LCBVcGRhdGVDb21tYW5kIH0gPSByZXF1aXJlKCdAYXdzLXNkay9saWItZHluYW1vZGInKTtcblxuICAgICAgICBjb25zdCBiZWRyb2NrQ2xpZW50ID0gbmV3IEJlZHJvY2tSdW50aW1lQ2xpZW50KHsgcmVnaW9uOiBwcm9jZXNzLmVudi5BV1NfUkVHSU9OIH0pO1xuICAgICAgICBjb25zdCBkeW5hbW9DbGllbnQgPSBuZXcgRHluYW1vREJDbGllbnQoeyByZWdpb246IHByb2Nlc3MuZW52LkFXU19SRUdJT04gfSk7XG4gICAgICAgIGNvbnN0IGRvY0NsaWVudCA9IER5bmFtb0RCRG9jdW1lbnRDbGllbnQuZnJvbShkeW5hbW9DbGllbnQpO1xuXG4gICAgICAgIGV4cG9ydHMuaGFuZGxlciA9IGFzeW5jIChldmVudCkgPT4ge1xuICAgICAgICAgIGZvciAoY29uc3QgcmVjb3JkIG9mIGV2ZW50LlJlY29yZHMpIHtcbiAgICAgICAgICAgIGlmIChyZWNvcmQuZXZlbnROYW1lID09PSAnSU5TRVJUJyB8fCByZWNvcmQuZXZlbnROYW1lID09PSAnTU9ESUZZJykge1xuICAgICAgICAgICAgICBjb25zdCBuZXdJbWFnZSA9IHJlY29yZC5keW5hbW9kYi5OZXdJbWFnZTtcbiAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgIGlmIChuZXdJbWFnZS5wcm9jZXNzaW5nU3RhdHVzPy5TID09PSAnQ0xBU1NJRklFRCcpIHtcbiAgICAgICAgICAgICAgICBjb25zdCBkb2N1bWVudElkID0gbmV3SW1hZ2UuZG9jdW1lbnRJZC5TO1xuICAgICAgICAgICAgICAgIGNvbnN0IGV4dHJhY3RlZFRleHQgPSBuZXdJbWFnZS5vY3JSZXN1bHRzPy5NPy5leHRyYWN0ZWRUZXh0Py5TIHx8ICcnO1xuICAgICAgICAgICAgICAgIFxuICAgICAgICAgICAgICAgIHRyeSB7XG4gICAgICAgICAgICAgICAgICBjb25zdCBwcm9tcHQgPSBcXGBQcm92aWRlIGEgY29uY2lzZSBzdW1tYXJ5IG9mIHRoZSBmb2xsb3dpbmcgZG9jdW1lbnQgdGV4dCBpbiAyLTMgc2VudGVuY2VzOlxuICAgICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgICBcXCR7ZXh0cmFjdGVkVGV4dH1cXGA7XG4gICAgICAgICAgICAgICAgICBcbiAgICAgICAgICAgICAgICAgIGNvbnN0IGNvbW1hbmQgPSBuZXcgSW52b2tlTW9kZWxDb21tYW5kKHtcbiAgICAgICAgICAgICAgICAgICAgbW9kZWxJZDogJ2dsb2JhbC5hbnRocm9waWMuY2xhdWRlLXNvbm5ldC00LTIwMjUwNTE0LXYxOjAnLFxuICAgICAgICAgICAgICAgICAgICBjb250ZW50VHlwZTogJ2FwcGxpY2F0aW9uL2pzb24nLFxuICAgICAgICAgICAgICAgICAgICBhY2NlcHQ6ICdhcHBsaWNhdGlvbi9qc29uJyxcbiAgICAgICAgICAgICAgICAgICAgYm9keTogSlNPTi5zdHJpbmdpZnkoe1xuICAgICAgICAgICAgICAgICAgICAgIGFudGhyb3BpY192ZXJzaW9uOiAnYmVkcm9jay0yMDIzLTA1LTMxJyxcbiAgICAgICAgICAgICAgICAgICAgICBtYXhfdG9rZW5zOiAyMDAsXG4gICAgICAgICAgICAgICAgICAgICAgbWVzc2FnZXM6IFt7XG4gICAgICAgICAgICAgICAgICAgICAgICByb2xlOiAndXNlcicsXG4gICAgICAgICAgICAgICAgICAgICAgICBjb250ZW50OiBwcm9tcHRcbiAgICAgICAgICAgICAgICAgICAgICB9XVxuICAgICAgICAgICAgICAgICAgICB9KVxuICAgICAgICAgICAgICAgICAgfSk7XG4gICAgICAgICAgICAgICAgICBcbiAgICAgICAgICAgICAgICAgIGNvbnN0IHJlc3BvbnNlID0gYXdhaXQgYmVkcm9ja0NsaWVudC5zZW5kKGNvbW1hbmQpO1xuICAgICAgICAgICAgICAgICAgY29uc3QgcmVzcG9uc2VCb2R5ID0gSlNPTi5wYXJzZShuZXcgVGV4dERlY29kZXIoKS5kZWNvZGUocmVzcG9uc2UuYm9keSkpO1xuICAgICAgICAgICAgICAgICAgY29uc3Qgc3VtbWFyeSA9IHJlc3BvbnNlQm9keS5jb250ZW50WzBdLnRleHQudHJpbSgpO1xuICAgICAgICAgICAgICAgICAgXG4gICAgICAgICAgICAgICAgICBhd2FpdCBkb2NDbGllbnQuc2VuZChuZXcgVXBkYXRlQ29tbWFuZCh7XG4gICAgICAgICAgICAgICAgICAgIFRhYmxlTmFtZTogcHJvY2Vzcy5lbnYuVEFCTEVfTkFNRSxcbiAgICAgICAgICAgICAgICAgICAgS2V5OiB7IGRvY3VtZW50SWQgfSxcbiAgICAgICAgICAgICAgICAgICAgVXBkYXRlRXhwcmVzc2lvbjogJ1NFVCBzdW1tYXJ5ID0gOnN1bW1hcnksIHByb2Nlc3NpbmdTdGF0dXMgPSA6c3RhdHVzJyxcbiAgICAgICAgICAgICAgICAgICAgRXhwcmVzc2lvbkF0dHJpYnV0ZVZhbHVlczoge1xuICAgICAgICAgICAgICAgICAgICAgICc6c3VtbWFyeSc6IHtcbiAgICAgICAgICAgICAgICAgICAgICAgIGNvbnRlbnQ6IHN1bW1hcnksXG4gICAgICAgICAgICAgICAgICAgICAgICBsZW5ndGg6IHN1bW1hcnkubGVuZ3RoXG4gICAgICAgICAgICAgICAgICAgICAgfSxcbiAgICAgICAgICAgICAgICAgICAgICAnOnN0YXR1cyc6ICdTVU1NQVJJWkVEJ1xuICAgICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgICB9KSk7XG4gICAgICAgICAgICAgICAgICBcbiAgICAgICAgICAgICAgICB9IGNhdGNoIChlcnJvcikge1xuICAgICAgICAgICAgICAgICAgY29uc29sZS5lcnJvcignU3VtbWFyaXphdGlvbiBlcnJvcjonLCBlcnJvcik7XG4gICAgICAgICAgICAgICAgICBhd2FpdCBkb2NDbGllbnQuc2VuZChuZXcgVXBkYXRlQ29tbWFuZCh7XG4gICAgICAgICAgICAgICAgICAgIFRhYmxlTmFtZTogcHJvY2Vzcy5lbnYuVEFCTEVfTkFNRSxcbiAgICAgICAgICAgICAgICAgICAgS2V5OiB7IGRvY3VtZW50SWQgfSxcbiAgICAgICAgICAgICAgICAgICAgVXBkYXRlRXhwcmVzc2lvbjogJ1NFVCBwcm9jZXNzaW5nU3RhdHVzID0gOnN0YXR1cywgZXJyb3JzID0gbGlzdF9hcHBlbmQoaWZfbm90X2V4aXN0cyhlcnJvcnMsIDplbXB0eV9saXN0KSwgOmVycm9yKScsXG4gICAgICAgICAgICAgICAgICAgIEV4cHJlc3Npb25BdHRyaWJ1dGVWYWx1ZXM6IHtcbiAgICAgICAgICAgICAgICAgICAgICAnOnN0YXR1cyc6ICdFUlJPUicsXG4gICAgICAgICAgICAgICAgICAgICAgJzplcnJvcic6IFtlcnJvci5tZXNzYWdlXSxcbiAgICAgICAgICAgICAgICAgICAgICAnOmVtcHR5X2xpc3QnOiBbXVxuICAgICAgICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgICAgICB9KSk7XG4gICAgICAgICAgICAgICAgfVxuICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9XG4gICAgICAgICAgfVxuICAgICAgICB9O1xuICAgICAgYCksXG4gICAgICBlbnZpcm9ubWVudDoge1xuICAgICAgICBUQUJMRV9OQU1FOiByZXN1bHRzVGFibGUudGFibGVOYW1lXG4gICAgICB9LFxuICAgICAgcm9sZTogbGFtYmRhUm9sZVxuICAgIH0pO1xuXG4gICAgLy8gUmVzdWx0cyBSZXRyaWV2YWwgTGFtYmRhXG4gICAgY29uc3QgcmVzdWx0c1JldHJpZXZlciA9IG5ldyBsYW1iZGEuRnVuY3Rpb24odGhpcywgJ1Jlc3VsdHNSZXRyaWV2ZXIxMDA0MjAyNTEyNTUnLCB7XG4gICAgICBmdW5jdGlvbk5hbWU6ICdpZHAtcmVzdWx0cy1yZXRyaWV2ZXItMTAwNDIwMjUxMjU1JyxcbiAgICAgIHJ1bnRpbWU6IGxhbWJkYS5SdW50aW1lLk5PREVKU18xOF9YLFxuICAgICAgaGFuZGxlcjogJ2luZGV4LmhhbmRsZXInLFxuICAgICAgY29kZTogbGFtYmRhLkNvZGUuZnJvbUlubGluZShgXG4gICAgICAgIGNvbnN0IHsgRHluYW1vREJDbGllbnQgfSA9IHJlcXVpcmUoJ0Bhd3Mtc2RrL2NsaWVudC1keW5hbW9kYicpO1xuICAgICAgICBjb25zdCB7IER5bmFtb0RCRG9jdW1lbnRDbGllbnQsIEdldENvbW1hbmQgfSA9IHJlcXVpcmUoJ0Bhd3Mtc2RrL2xpYi1keW5hbW9kYicpO1xuXG4gICAgICAgIGNvbnN0IGR5bmFtb0NsaWVudCA9IG5ldyBEeW5hbW9EQkNsaWVudCh7IHJlZ2lvbjogcHJvY2Vzcy5lbnYuQVdTX1JFR0lPTiB9KTtcbiAgICAgICAgY29uc3QgZG9jQ2xpZW50ID0gRHluYW1vREJEb2N1bWVudENsaWVudC5mcm9tKGR5bmFtb0NsaWVudCk7XG5cbiAgICAgICAgZXhwb3J0cy5oYW5kbGVyID0gYXN5bmMgKGV2ZW50KSA9PiB7XG4gICAgICAgICAgY29uc3QgaGVhZGVycyA9IHtcbiAgICAgICAgICAgICdBY2Nlc3MtQ29udHJvbC1BbGxvdy1PcmlnaW4nOiAnKicsXG4gICAgICAgICAgICAnQWNjZXNzLUNvbnRyb2wtQWxsb3ctSGVhZGVycyc6ICdDb250ZW50LVR5cGUnLFxuICAgICAgICAgICAgJ0FjY2Vzcy1Db250cm9sLUFsbG93LU1ldGhvZHMnOiAnT1BUSU9OUyxQT1NULEdFVCdcbiAgICAgICAgICB9O1xuXG4gICAgICAgICAgaWYgKGV2ZW50Lmh0dHBNZXRob2QgPT09ICdPUFRJT05TJykge1xuICAgICAgICAgICAgcmV0dXJuIHsgc3RhdHVzQ29kZTogMjAwLCBoZWFkZXJzIH07XG4gICAgICAgICAgfVxuXG4gICAgICAgICAgdHJ5IHtcbiAgICAgICAgICAgIGNvbnN0IGRvY3VtZW50SWQgPSBldmVudC5wYXRoUGFyYW1ldGVycy5kb2N1bWVudElkO1xuICAgICAgICAgICAgXG4gICAgICAgICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCBkb2NDbGllbnQuc2VuZChuZXcgR2V0Q29tbWFuZCh7XG4gICAgICAgICAgICAgIFRhYmxlTmFtZTogcHJvY2Vzcy5lbnYuVEFCTEVfTkFNRSxcbiAgICAgICAgICAgICAgS2V5OiB7IGRvY3VtZW50SWQgfVxuICAgICAgICAgICAgfSkpO1xuICAgICAgICAgICAgXG4gICAgICAgICAgICBpZiAoIXJlc3VsdC5JdGVtKSB7XG4gICAgICAgICAgICAgIHJldHVybiB7XG4gICAgICAgICAgICAgICAgc3RhdHVzQ29kZTogNDA0LFxuICAgICAgICAgICAgICAgIGhlYWRlcnMsXG4gICAgICAgICAgICAgICAgYm9keTogSlNPTi5zdHJpbmdpZnkoeyBlcnJvcjogJ0RvY3VtZW50IG5vdCBmb3VuZCcgfSlcbiAgICAgICAgICAgICAgfTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICAgIFxuICAgICAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICAgICAgc3RhdHVzQ29kZTogMjAwLFxuICAgICAgICAgICAgICBoZWFkZXJzLFxuICAgICAgICAgICAgICBib2R5OiBKU09OLnN0cmluZ2lmeShyZXN1bHQuSXRlbSlcbiAgICAgICAgICAgIH07XG4gICAgICAgICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgICAgICAgIGNvbnNvbGUuZXJyb3IoJ0Vycm9yOicsIGVycm9yKTtcbiAgICAgICAgICAgIHJldHVybiB7XG4gICAgICAgICAgICAgIHN0YXR1c0NvZGU6IDUwMCxcbiAgICAgICAgICAgICAgaGVhZGVycyxcbiAgICAgICAgICAgICAgYm9keTogSlNPTi5zdHJpbmdpZnkoeyBlcnJvcjogZXJyb3IubWVzc2FnZSB9KVxuICAgICAgICAgICAgfTtcbiAgICAgICAgICB9XG4gICAgICAgIH07XG4gICAgICBgKSxcbiAgICAgIGVudmlyb25tZW50OiB7XG4gICAgICAgIFRBQkxFX05BTUU6IHJlc3VsdHNUYWJsZS50YWJsZU5hbWVcbiAgICAgIH0sXG4gICAgICByb2xlOiBsYW1iZGFSb2xlXG4gICAgfSk7XG5cbiAgICAvLyBTMyBFdmVudCBOb3RpZmljYXRpb24gdG8gdHJpZ2dlciBPQ1JcbiAgICBkb2N1bWVudEJ1Y2tldC5hZGRFdmVudE5vdGlmaWNhdGlvbihcbiAgICAgIHMzLkV2ZW50VHlwZS5PQkpFQ1RfQ1JFQVRFRCxcbiAgICAgIG5ldyBzM24uTGFtYmRhRGVzdGluYXRpb24ob2NyUHJvY2Vzc29yKSxcbiAgICAgIHsgcHJlZml4OiAnZG9jdW1lbnRzLycgfVxuICAgICk7XG5cbiAgICAvLyBEeW5hbW9EQiBTdHJlYW0gdG8gdHJpZ2dlciBjbGFzc2lmaWNhdGlvbiBhbmQgc3VtbWFyaXphdGlvblxuICAgIGNvbnN0IGNsYXNzaWZpY2F0aW9uRXZlbnRTb3VyY2UgPSBuZXcgbGFtYmRhLkV2ZW50U291cmNlTWFwcGluZyh0aGlzLCAnQ2xhc3NpZmljYXRpb25FdmVudFNvdXJjZTEwMDQyMDI1MTI1NScsIHtcbiAgICAgIHRhcmdldDogY2xhc3NpZmljYXRpb25Qcm9jZXNzb3IsXG4gICAgICBldmVudFNvdXJjZUFybjogcmVzdWx0c1RhYmxlLnRhYmxlU3RyZWFtQXJuISxcbiAgICAgIHN0YXJ0aW5nUG9zaXRpb246IGxhbWJkYS5TdGFydGluZ1Bvc2l0aW9uLkxBVEVTVCxcbiAgICAgIGJhdGNoU2l6ZTogMVxuICAgIH0pO1xuXG4gICAgY29uc3Qgc3VtbWFyaXphdGlvbkV2ZW50U291cmNlID0gbmV3IGxhbWJkYS5FdmVudFNvdXJjZU1hcHBpbmcodGhpcywgJ1N1bW1hcml6YXRpb25FdmVudFNvdXJjZTEwMDQyMDI1MTI1NScsIHtcbiAgICAgIHRhcmdldDogc3VtbWFyaXphdGlvblByb2Nlc3NvcixcbiAgICAgIGV2ZW50U291cmNlQXJuOiByZXN1bHRzVGFibGUudGFibGVTdHJlYW1Bcm4hLFxuICAgICAgc3RhcnRpbmdQb3NpdGlvbjogbGFtYmRhLlN0YXJ0aW5nUG9zaXRpb24uTEFURVNULFxuICAgICAgYmF0Y2hTaXplOiAxXG4gICAgfSk7XG5cbiAgICAvLyBBUEkgR2F0ZXdheVxuICAgIGNvbnN0IGFwaSA9IG5ldyBhcGlnYXRld2F5LlJlc3RBcGkodGhpcywgJ0lkcEFwaTEwMDQyMDI1MTI1NScsIHtcbiAgICAgIHJlc3RBcGlOYW1lOiAnaWRwLWFwaS0xMDA0MjAyNTEyNTUnLFxuICAgICAgZGVmYXVsdENvcnNQcmVmbGlnaHRPcHRpb25zOiB7XG4gICAgICAgIGFsbG93T3JpZ2luczogYXBpZ2F0ZXdheS5Db3JzLkFMTF9PUklHSU5TLFxuICAgICAgICBhbGxvd01ldGhvZHM6IGFwaWdhdGV3YXkuQ29ycy5BTExfTUVUSE9EUyxcbiAgICAgICAgYWxsb3dIZWFkZXJzOiBbJ0NvbnRlbnQtVHlwZScsICdBdXRob3JpemF0aW9uJ11cbiAgICAgIH1cbiAgICB9KTtcblxuICAgIC8vIEFQSSBHYXRld2F5IGVuZHBvaW50c1xuICAgIGNvbnN0IHVwbG9hZEludGVncmF0aW9uID0gbmV3IGFwaWdhdGV3YXkuTGFtYmRhSW50ZWdyYXRpb24odXBsb2FkSGFuZGxlcik7XG4gICAgYXBpLnJvb3QuYWRkUmVzb3VyY2UoJ3VwbG9hZCcpLmFkZE1ldGhvZCgnUE9TVCcsIHVwbG9hZEludGVncmF0aW9uKTtcblxuICAgIGNvbnN0IHJlc3VsdHNSZXNvdXJjZSA9IGFwaS5yb290LmFkZFJlc291cmNlKCdyZXN1bHRzJyk7XG4gICAgY29uc3QgZG9jdW1lbnRSZXNvdXJjZSA9IHJlc3VsdHNSZXNvdXJjZS5hZGRSZXNvdXJjZSgne2RvY3VtZW50SWR9Jyk7XG4gICAgY29uc3QgcmVzdWx0c0ludGVncmF0aW9uID0gbmV3IGFwaWdhdGV3YXkuTGFtYmRhSW50ZWdyYXRpb24ocmVzdWx0c1JldHJpZXZlcik7XG4gICAgZG9jdW1lbnRSZXNvdXJjZS5hZGRNZXRob2QoJ0dFVCcsIHJlc3VsdHNJbnRlZ3JhdGlvbik7XG5cbiAgICAvLyBPdXRwdXRzXG4gICAgbmV3IGNkay5DZm5PdXRwdXQodGhpcywgJ0FwaVVybCcsIHtcbiAgICAgIHZhbHVlOiBhcGkudXJsLFxuICAgICAgZGVzY3JpcHRpb246ICdBUEkgR2F0ZXdheSBVUkwnXG4gICAgfSk7XG5cbiAgICBuZXcgY2RrLkNmbk91dHB1dCh0aGlzLCAnQnVja2V0TmFtZScsIHtcbiAgICAgIHZhbHVlOiBkb2N1bWVudEJ1Y2tldC5idWNrZXROYW1lLFxuICAgICAgZGVzY3JpcHRpb246ICdTMyBCdWNrZXQgTmFtZSdcbiAgICB9KTtcblxuICAgIG5ldyBjZGsuQ2ZuT3V0cHV0KHRoaXMsICdUYWJsZU5hbWUnLCB7XG4gICAgICB2YWx1ZTogcmVzdWx0c1RhYmxlLnRhYmxlTmFtZSxcbiAgICAgIGRlc2NyaXB0aW9uOiAnRHluYW1vREIgVGFibGUgTmFtZSdcbiAgICB9KTtcbiAgfVxufVxuIl19