import React, { useState, useEffect } from 'react';
import type { GlobalSettings } from '../lib/workflow-transformer';

interface GlobalSettingsPanelProps {
  settings: GlobalSettings;
  onSave: (settings: GlobalSettings) => void;
}

export function GlobalSettingsPanel({ settings, onSave }: GlobalSettingsPanelProps) {
  const [formData, setFormData] = useState(settings);

  useEffect(() => {
    setFormData(settings);
  }, [settings]);

  const handleChange = (field: keyof GlobalSettings, value: any) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleOutputChange = (key: string, value: string) => {
    setFormData(prev => ({
      ...prev,
      output: {
        ...prev.output,
        [key]: value
      }
    }));
  };

  const handleRemoveOutput = (key: string) => {
    setFormData(prev => {
      const newOutput = { ...prev.output };
      delete newOutput[key];
      return {
        ...prev,
        output: newOutput
      };
    });
  };

  const handleAddOutput = () => {
    const key = prompt('Enter output key:');
    if (key && key.trim()) {
      handleOutputChange(key.trim(), '');
    }
  };

  const handleSave = () => {
    onSave(formData);
  };

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-semibold mb-4">Global Workflow Settings</h3>
        
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Workflow Name *
            </label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => handleChange('name', e.target.value)}
              placeholder="Enter workflow name"
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Version
            </label>
            <input
              type="text"
              value={formData.version}
              onChange={(e) => handleChange('version', e.target.value)}
              placeholder="1.0.0"
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Namespace
            </label>
            <input
              type="text"
              value={formData.namespace}
              onChange={(e) => handleChange('namespace', e.target.value)}
              placeholder="default"
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Global Outputs
            </label>
            <div className="space-y-2">
              {Object.entries(formData.output).map(([key, value]) => (
                <div key={key} className="flex gap-2">
                  <input
                    type="text"
                    value={key}
                    readOnly
                    className="flex-1 px-3 py-2 bg-gray-100 border border-gray-300 rounded-md"
                  />
                  <input
                    type="text"
                    value={String(value)}
                    onChange={(e) => handleOutputChange(key, e.target.value)}
                    placeholder="Output expression"
                    className="flex-2 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveOutput(key)}
                    className="px-3 py-2 text-red-600 hover:text-red-800"
                  >
                    Remove
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={handleAddOutput}
                className="w-full px-3 py-2 border border-dashed border-gray-300 rounded-md text-gray-600 hover:border-gray-400 hover:text-gray-800"
              >
                Add Output
              </button>
            </div>
          </div>
        </div>
        
        <div className="mt-6 pt-4 border-t">
          <button
            onClick={handleSave}
            className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            Save Global Settings
          </button>
        </div>
      </div>
    </div>
  );
}
