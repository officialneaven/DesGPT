import { useCallback, useRef, useState } from 'react';
import {
  buildBrochureFormData,
  startBrochureStream,
  buildBrochureEditFormData,
  startBrochureEditStream,
} from '../api/brochure';
import { BROCHURE_STEPS, BROCHURE_SKELETON_STEPS, BROCHURE_EDIT_STEPS } from '../utils/constants';
import type { PipelineStep, SSEEvent, BrochureConfig, BrochureResult } from '../types';

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

export default function useBrochureGeneration() {
  const [steps, setSteps] = useState<PipelineStep[]>(
    BROCHURE_STEPS.map((s) => ({ ...s }))
  );
  const [isRunning, setIsRunning] = useState(false);
  const [result, setResult] = useState<BrochureResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const controllerRef = useRef<AbortController | null>(null);

  const updateStep = (stepNum: number, patch: Partial<PipelineStep>) => {
    setSteps((prev) =>
      prev.map((s) => (s.step === stepNum ? { ...s, ...patch } : s))
    );
  };

  const handleEvent = useCallback((event: SSEEvent) => {
    const { step, status, label, data } = event;

    if (status === 'running') {
      // Use SSE label as sublabel for real-time progress (e.g., "Generating page 2/4...")
      updateStep(step, { status: 'running', startedAt: Date.now(), sublabel: label });
    } else if (status === 'completed') {
      updateStep(step, { status: 'completed', completedAt: Date.now(), data });
    } else if (status === 'error') {
      if (step === 0) {
        setError((data?.error as string) || 'Generation failed');
        setIsRunning(false);
      } else {
        updateStep(step, { status: 'error', data });
      }
    } else if (status === 'done' && data) {
      setResult({
        brochure_id: data.brochure_id as string,
        preview_url: data.preview_url as string,
        paper_size: (data.paper_size as string) || 'a4-portrait',
      });
    }
  }, []);

  const startGeneration = useCallback(
    (images: File[], config: BrochureConfig, contentFile?: File, logoFile?: File) => {
      // Reset state — use skeleton steps if template selected
      const baseSteps = config.template_id != null ? BROCHURE_SKELETON_STEPS : BROCHURE_STEPS;
      setSteps(baseSteps.map((s) => ({ ...s, status: 'pending' })));
      setResult(null);
      setError(null);
      setIsRunning(true);

      // Add to chat history
      setChatHistory((prev) => [
        ...prev,
        { role: 'user', content: config.description, timestamp: Date.now() },
      ]);

      const formData = buildBrochureFormData(images, config, contentFile, logoFile);

      controllerRef.current = startBrochureStream(
        formData,
        (event) => {
          handleEvent(event);
          if (event.status === 'done') {
            setChatHistory((prev) => [
              ...prev,
              { role: 'assistant', content: 'Brochure generated successfully', timestamp: Date.now() },
            ]);
          }
        },
        (errMsg) => {
          setError(errMsg);
          setIsRunning(false);
          setChatHistory((prev) => [
            ...prev,
            { role: 'assistant', content: `Error: ${errMsg}`, timestamp: Date.now() },
          ]);
        },
        () => {
          setIsRunning(false);
        }
      );
    },
    [handleEvent]
  );

  const editBrochure = useCallback(
    (prompt: string, config: BrochureConfig) => {
      if (!result?.brochure_id) return;

      setSteps(BROCHURE_EDIT_STEPS.map((s) => ({ ...s, status: 'pending' })));
      setError(null);
      setIsRunning(true);

      // Add to chat history
      setChatHistory((prev) => [
        ...prev,
        { role: 'user', content: prompt, timestamp: Date.now() },
      ]);

      const formData = buildBrochureEditFormData({
        brochureId: result.brochure_id,
        prompt,
        provider: config.provider,
        apiKey: config.api_key || undefined,
        model: config.model || undefined,
        language: config.language,
      });

      controllerRef.current = startBrochureEditStream(
        result.brochure_id,
        formData,
        (event) => {
          handleEvent(event);
          if (event.status === 'done') {
            setRefreshKey((k) => k + 1);
            setChatHistory((prev) => [
              ...prev,
              { role: 'assistant', content: 'Brochure updated successfully', timestamp: Date.now() },
            ]);
          }
        },
        (errMsg) => {
          setError(errMsg);
          setIsRunning(false);
          setChatHistory((prev) => [
            ...prev,
            { role: 'assistant', content: `Error: ${errMsg}`, timestamp: Date.now() },
          ]);
        },
        () => {
          setIsRunning(false);
        }
      );
    },
    [handleEvent, result]
  );

  const cancel = useCallback(() => {
    controllerRef.current?.abort();
    setIsRunning(false);
  }, []);

  const reset = useCallback(() => {
    controllerRef.current?.abort();
    setSteps(BROCHURE_STEPS.map((s) => ({ ...s })));
    setResult(null);
    setError(null);
    setIsRunning(false);
    setChatHistory([]);
    setRefreshKey(0);
  }, []);

  return {
    steps,
    isRunning,
    result,
    error,
    chatHistory,
    refreshKey,
    startGeneration,
    editBrochure,
    cancel,
    reset,
  };
}
