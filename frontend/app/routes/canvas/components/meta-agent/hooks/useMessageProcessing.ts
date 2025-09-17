import { useState, useCallback, useRef } from 'react';

interface MessageProcessingState {
  isProcessing: boolean;
  message: string;
  type: 'loading' | 'processing' | 'thinking';
  error: string | null;
}

export interface UseMessageProcessingReturn extends MessageProcessingState {
  startProcessing: (message?: string, type?: 'loading' | 'processing' | 'thinking') => void;
  stopProcessing: () => void;
  setError: (error: string) => void;
  clearError: () => void;
  updateMessage: (message: string) => void;
}

export const useMessageProcessing = (
  defaultMessage: string = 'Processing...'
): UseMessageProcessingReturn => {
  const [state, setState] = useState<MessageProcessingState>({
    isProcessing: false,
    message: defaultMessage,
    type: 'loading',
    error: null
  });

  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  const startProcessing = useCallback((
    message?: string,
    type: 'loading' | 'processing' | 'thinking' = 'loading'
  ) => {
    // Clear any existing timeout
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }

    setState(prev => ({
      ...prev,
      isProcessing: true,
      message: message || defaultMessage,
      type,
      error: null
    }));
  }, [defaultMessage]);

  const stopProcessing = useCallback(() => {
    // Clear any existing timeout
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }

    setState(prev => ({
      ...prev,
      isProcessing: false
    }));
  }, []);

  const setError = useCallback((error: string) => {
    setState(prev => ({
      ...prev,
      isProcessing: false,
      error
    }));
  }, []);

  const clearError = useCallback(() => {
    setState(prev => ({
      ...prev,
      error: null
    }));
  }, []);

  const updateMessage = useCallback((message: string) => {
    setState(prev => ({
      ...prev,
      message
    }));
  }, []);

  return {
    ...state,
    startProcessing,
    stopProcessing,
    setError,
    clearError,
    updateMessage
  };
};
