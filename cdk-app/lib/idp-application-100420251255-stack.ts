import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as apigateway from 'aws-cdk-lib/aws-apigateway';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as s3n from 'aws-cdk-lib/aws-s3-notifications';
import * as path from 'path';

export class IdpApplication100420251255Stack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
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
    documentBucket.addEventNotification(
      s3.EventType.OBJECT_CREATED,
      new s3n.LambdaDestination(ocrProcessor),
      { prefix: 'documents/' }
    );

    // DynamoDB Stream to trigger classification and summarization
    const classificationEventSource = new lambda.EventSourceMapping(this, 'ClassificationEventSource100420251255', {
      target: classificationProcessor,
      eventSourceArn: resultsTable.tableStreamArn!,
      startingPosition: lambda.StartingPosition.LATEST,
      batchSize: 1
    });

    const summarizationEventSource = new lambda.EventSourceMapping(this, 'SummarizationEventSource100420251255', {
      target: summarizationProcessor,
      eventSourceArn: resultsTable.tableStreamArn!,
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
