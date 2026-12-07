import api from './api';

export function transcribeAudio({ audioBlob, language = 'en', mockText = '' }) {
  const formData = new FormData();
  formData.append('audio', audioBlob, 'recording.webm');
  formData.append('language', language);
  if (mockText) {
    formData.append('mockText', mockText);
  }
  return api.post('/ai/transcribe', formData, { timeoutMs: 12000 });
}

export function extractRequestFields({ text, language = 'en', context = {} }) {
  return api.post('/ai/extract', { text, language, context }, { timeoutMs: 12000 });
}

export function readDoctorSlip({ imageFile, language = 'en' }) {
  const formData = new FormData();
  formData.append('image', imageFile);
  formData.append('language', language);
  return api.post('/ai/read-slip', formData, { timeoutMs: 15000 });
}
