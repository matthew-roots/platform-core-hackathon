/**
 * Simple test for knowledge loader without Encore dependencies
 */

import * as fs from 'fs/promises';
import * as path from 'path';

async function testKnowledgeFile() {
  console.log("🧪 Testing Knowledge File Loading...\n");
  
  try {
    // Check if the knowledge file exists
    const guidePath = path.join(
      __dirname,
      '..',
      'knowledge',
      'system-integrator-workflow-guide.md'
    );
    
    console.log("📁 Checking file at:", guidePath);
    
    const fileExists = await fs.access(guidePath).then(() => true).catch(() => false);
    
    if (!fileExists) {
      console.error("❌ Knowledge file not found at:", guidePath);
      return;
    }
    
    // Read the file
    const content = await fs.readFile(guidePath, 'utf-8');
    
    console.log("✅ File loaded successfully!");
    console.log("📊 File statistics:");
    console.log("  - Size:", content.length, "characters");
    console.log("  - Lines:", content.split('\n').length);
    
    // Check for key sections
    const sections = [
      "Core Concepts",
      "Step Types Reference",
      "Flow Organization Patterns",
      "Variable Management",
      "Security & Governance",
      "Integration Patterns",
      "Debugging & Operations",
      "Best Practices",
      "Decision Trees"
    ];
    
    console.log("\n📚 Sections found:");
    for (const section of sections) {
      const found = content.includes(`## ${section}`);
      console.log(`  ${found ? '✅' : '❌'} ${section}`);
    }
    
    // Check for patterns
    const patterns = [
      "File Processing Pipeline",
      "Multi-System Integration",
      "Approval Workflow"
    ];
    
    console.log("\n🔧 Workflow patterns found:");
    for (const pattern of patterns) {
      const found = content.includes(`Pattern: ${pattern}`);
      console.log(`  ${found ? '✅' : '❌'} ${pattern}`);
    }
    
    // Check for step types
    const stepTypes = [
      "HTTP Trigger",
      "Evaluate Step",
      "Logic Step",
      "Code Step",
      "Document Extraction",
      "Try Block",
      "Exception Flow"
    ];
    
    console.log("\n📋 Step types documented:");
    let stepTypesFound = 0;
    for (const stepType of stepTypes) {
      const found = content.includes(stepType);
      if (found) stepTypesFound++;
      console.log(`  ${found ? '✅' : '❌'} ${stepType}`);
    }
    
    console.log("\n✅ Summary:");
    console.log(`  - Sections: ${sections.filter(s => content.includes(`## ${s}`)).length}/${sections.length}`);
    console.log(`  - Patterns: ${patterns.filter(p => content.includes(`Pattern: ${p}`)).length}/${patterns.length}`);
    console.log(`  - Step Types: ${stepTypesFound}/${stepTypes.length}`);
    
    console.log("\n🎉 Knowledge file test completed successfully!");
    
  } catch (error) {
    console.error("❌ Error during test:", error);
  }
}

// Run the test
testKnowledgeFile().catch(console.error);