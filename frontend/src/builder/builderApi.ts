import axios from 'axios';

const client = axios.create({
  baseURL: '/api',
  timeout: 300_000, // 5 min for image gen
});

export async function generateBuilderImage(
  prompt: string,
  size: string = '1024x1024',
  apiKey?: string,
): Promise<{ image: string; size: string }> {
  const formData = new FormData();
  formData.append('prompt', prompt);
  formData.append('size', size);
  if (apiKey) formData.append('api_key', apiKey);

  const res = await client.post('/builder/generate-image', formData);
  return res.data;
}
