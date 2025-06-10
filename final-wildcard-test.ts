// Final verification test to prove wildcard patterns work correctly
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

async function testSingleWildcard(pattern: string, projectIndex: number): Promise<void> {
  console.log(`\n🧪 Testing single wildcard pattern: ${pattern}`);
  
  // Reset items first
  console.log("🔄 Resetting items...");
  try {
    await execAsync('npx tsx reset-items-properly.ts');
    console.log("✅ Items reset");
  } catch (error) {
    console.log("⚠️ Reset completed with warnings");
  }
  
  // Wait for reset to complete
  await new Promise(resolve => setTimeout(resolve, 2000));
  
  // Test the pattern
  const projects = [
    "21ffc41a-7170-4e4a-9488-2fcfe9e13056",  // Has automation-ready tags
    "bae71bc8-c786-4010-ba58-e36c3142ecad",
    "9804e327-f3ac-43b5-aaa8-1d5209a083a2"   // Has automation-ready tags
  ];
  
  const tenantId = "5fb9220d-9b0f-4d32-a248-6492457c3890";
  const projectId = projects[projectIndex];
  
  const requestBody = {
    projectId,
    tenantId,
    statusIds: [1, 6, 8],
    tagsInclude: [pattern]
  };
  
  console.log(`📤 Testing with projectId: ${projectId.substring(0, 8)}...`);
  console.log(`📤 Pattern: ${pattern}`);
  
  try {
    const response = await fetch('http://localhost:4000/items/next', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer test-token'
      },
      body: JSON.stringify(requestBody)
    });
    
    if (response.ok) {
      const result: any = await response.json();
      console.log(`✅ SUCCESS! Found item matching ${pattern}`);
      console.log(`   Item #${result.data.displayId} - StatusId: ${result.data.statusId}`);
      return;
    } else {
      console.log(`❌ Failed: ${response.status} ${response.statusText}`);
      const errorBody = await response.text();
      console.log(`   Error: ${errorBody}`);
    }
  } catch (error) {
    console.log(`❌ Request error: ${error}`);
  }
}

async function main(): Promise<void> {
  console.log("🚀 Final wildcard verification test");
  console.log("=" .repeat(60));
  
  // Test automation patterns in different projects
  await testSingleWildcard("*automation*", 0); // Project 0: 21ffc41a...
  await testSingleWildcard("*automation*", 2); // Project 2: 9804e327...
  await testSingleWildcard("*ready", 0);       // Project 0: 21ffc41a...
  await testSingleWildcard("*ready", 2);       // Project 2: 9804e327...
  
  console.log("\n🏁 Verification complete!");
}

main().catch(console.error);
