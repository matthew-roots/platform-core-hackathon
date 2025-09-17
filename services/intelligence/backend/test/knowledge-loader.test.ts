import { describe, it, expect, beforeAll } from 'vitest';
import { knowledgeLoader } from '../services/knowledge-loader.service';

describe('KnowledgeLoaderService', () => {
  beforeAll(async () => {
    await knowledgeLoader.loadKnowledge();
  });

  describe('System Integrator Guide', () => {
    it('should load the system integrator guide', () => {
      const guide = knowledgeLoader.getSystemIntegratorGuide();
      expect(guide).toBeDefined();
      expect(guide?.length).toBeGreaterThan(1000);
      expect(guide).toContain('System Integrator Workflow Creation Guide');
    });

    it('should contain key sections', () => {
      const guide = knowledgeLoader.getSystemIntegratorGuide();
      expect(guide).toContain('## Core Concepts');
      expect(guide).toContain('## Step Types Reference');
      expect(guide).toContain('## Flow Organization Patterns');
      expect(guide).toContain('## Variable Management');
      expect(guide).toContain('## Security & Governance');
      expect(guide).toContain('## Best Practices');
    });
  });

  describe('Workflow Patterns', () => {
    it('should extract workflow patterns from the guide', () => {
      const patterns = knowledgeLoader.getWorkflowPatterns();
      expect(patterns).toBeDefined();
      expect(patterns.length).toBeGreaterThan(0);
      
      // Check for specific patterns
      const patternNames = patterns.map(p => p.name);
      expect(patternNames).toContain('File Processing Pipeline');
      expect(patternNames).toContain('Multi-System Integration');
      expect(patternNames).toContain('Approval Workflow with Routing');
    });

    it('should have complete pattern specifications', () => {
      const patterns = knowledgeLoader.getWorkflowPatterns();
      patterns.forEach(pattern => {
        expect(pattern).toHaveProperty('patternId');
        expect(pattern).toHaveProperty('name');
        expect(pattern).toHaveProperty('description');
        expect(pattern).toHaveProperty('category');
        expect(pattern).toHaveProperty('specification');
        expect(pattern.specification).toHaveProperty('states');
        expect(pattern.specification.states).toBeInstanceOf(Array);
      });
    });
  });

  describe('Best Practices', () => {
    it('should extract best practices', () => {
      const practices = knowledgeLoader.getBestPractices();
      expect(practices).toBeDefined();
      expect(practices.length).toBeGreaterThan(5);
      
      // Check for specific practices
      const practiceTexts = practices.join(' ');
      expect(practiceTexts).toContain('secrets');
      expect(practiceTexts).toContain('Vaults');
      expect(practiceTexts).toContain('error handling');
      expect(practiceTexts).toContain('subflows');
    });
  });

  describe('Context Retrieval', () => {
    it('should retrieve relevant context for security topics', () => {
      const context = knowledgeLoader.getRelevantContext('security vault credentials');
      expect(context).toBeDefined();
      expect(context).toContain('Security & Governance');
      expect(context).toContain('Vault');
      expect(context).toContain('credential');
    });

    it('should retrieve relevant context for step types', () => {
      const context = knowledgeLoader.getRelevantContext('evaluate step trigger');
      expect(context).toBeDefined();
      expect(context).toContain('Step Types Reference');
      expect(context).toContain('Evaluate Step');
      expect(context).toContain('HTTP Trigger');
    });

    it('should retrieve relevant context for error handling', () => {
      const context = knowledgeLoader.getRelevantContext('try catch exception error handling');
      expect(context).toBeDefined();
      expect(context).toContain('Flow Organization Patterns');
      expect(context).toContain('Try');
      expect(context).toContain('Exception');
    });
  });

  describe('Knowledge Search', () => {
    it('should search for specific terms in the knowledge base', () => {
      const results = knowledgeLoader.searchKnowledge('Try block');
      expect(results).toBeDefined();
      expect(results.length).toBeGreaterThan(0);
      expect(results.some(r => r.includes('Try'))).toBe(true);
    });

    it('should find workflow patterns in search', () => {
      const results = knowledgeLoader.searchKnowledge('File Processing Pipeline');
      expect(results).toBeDefined();
      expect(results.length).toBeGreaterThan(0);
      expect(results.some(r => r.includes('File Processing'))).toBe(true);
    });
  });
});