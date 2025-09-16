#!/usr/bin/env tsx

// Simple test script to verify the development server has the seeded data
import { faker } from '@faker-js/faker';
import { randomBytes } from 'crypto';
import { hash } from '@node-rs/bcrypt';

// Extract data from the seeding output
const TENANT_ID = '3dff95c5-217e-4338-b18c-48fbe24e196f';
const PROJECT_ID = 'd4fee37f-594e-4749-aaa7-8db85ce5a706';
const ITEM_ID = '5e642db9-0205-4aba-aaa5-762e5ed368ca'; // From seeding output

async function generateApiKeyData() {
  const API_KEY_LENGTH_BYTES = 32;
  const API_KEY_PREFIX_LENGTH = 8;
  
  const bytes = randomBytes(API_KEY_LENGTH_BYTES);
  const apiKey = bytes.toString("base64url").replace(/=/g, "");
  const apiKeyPrefix = apiKey.substring(0, API_KEY_PREFIX_LENGTH);
  const apiKeyHash = await hash(apiKey, 12);
  
  return { apiKey, apiKeyPrefix, apiKeyHash };
}

async function testApi() {
  console.log('Testing API with seeded data...');
  console.log(`Tenant: ${TENANT_ID}`);
  console.log(`Project: ${PROJECT_ID}`);
  console.log(`Item: ${ITEM_ID}`);
  
  // Generate test API key
  const { apiKey } = await generateApiKeyData();
  console.log(`Generated API Key for testing: ${apiKey}`);
  
  // Test endpoint
  const testUrl = `http://127.0.0.1:4000/items/${ITEM_ID}/full?projectId=${PROJECT_ID}&includeFields=false`;
  console.log(`Testing URL: ${testUrl}`);
  
  try {
    const response = await fetch(testUrl, {
      headers: {
        'X-API-Key': apiKey,
      }
    });
    
    console.log(`Response status: ${response.status}`);
    const data = await response.json();
    console.log('Response data:', JSON.stringify(data, null, 2));
    
  } catch (error) {
    console.error('Test failed:', error);
  }
}

testApi().catch(console.error);