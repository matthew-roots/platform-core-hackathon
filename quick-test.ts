// Quick test to check response structure
async function quickTest() {
  console.log("🔍 Quick test of getNextItem response structure");
  console.log("Starting fetch request...");
  
  const url = 'http://localhost:4000/items/next';
  const requestBody = {
    projectId: "21ffc41a-7170-4e4a-9488-2fcfe9e13056",
    tenantId: "11111111-1111-1111-1111-111111111111",
    statusIds: [1, 6, 8]
  };
  
  console.log("Request URL:", url);
  console.log("Request body:", JSON.stringify(requestBody, null, 2));
  
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer test-user-123'
      },
      body: JSON.stringify(requestBody)
    });
    
    console.log(`Status: ${response.status}`);
    console.log(`Headers:`, Object.fromEntries(response.headers.entries()));
    
    const result = await response.json();
    console.log(`Full response:`, JSON.stringify(result, null, 2));
    
  } catch (error) {
    console.error("Error:", error);
  }
}

quickTest();
